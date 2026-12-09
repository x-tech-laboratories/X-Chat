// The chat tree: every room the account is in, sorted by platform, then server or space, then chat. Pure code, so the
// daemon, the page and the tests all run it on plain room records.

// ── Types ────────────────────────────────────────────────────────────────────

// What a mautrix bridge writes into a room's m.bridge (or uk.half-shot.bridge) state, as far as the tree needs it.
export interface BridgeInfo {
  protocol: { id: string; displayname?: string; avatar_url?: string };
  network?: { id: string; displayname?: string; avatar_url?: string };
}

export interface RoomRecord {
  id: string;
  name: string;
  is_space: boolean;
  is_direct: boolean;
  bridge?: BridgeInfo;
  // Spaces that list this room as a child (m.space.child), in the order the account saw them.
  parent_spaces: string[];
  unread: number;
  highlight: number;
}

// The user's own layout, kept in Matrix account data so every session shares it.
export interface LayoutOverrides {
  names?: Record<string, string>;
  hidden?: string[];
  moves?: Record<string, { parent_id: string | null; position: number }>;
  folders?: { id: string; name: string; parent_id: string | null; position: number }[];
}

export type ChatNodeKind = "platform" | "server" | "space" | "bucket" | "folder" | "room";

export interface ChatNode {
  id: string;
  parent_id: string | null;
  position: number;
  kind: ChatNodeKind;
  name: string;
  // The Matrix room behind a room or space row.
  room_id?: string;
  // The room's own count, or for a container the sum of everything under it.
  unread: number;
  highlight: number;
}

export const LAYOUT_EVENT = "com.x-tech.chat.layout";

const MATRIX = "matrix";
const KIND_ORDER: Record<ChatNodeKind, number> = { platform: 0, folder: 1, server: 2, space: 3, bucket: 4, room: 5 };

// ── Helpers ──────────────────────────────────────────────────────────────────

const platform_id = (protocol: string) => `platform:${protocol}`;

function platform_name(bridge: BridgeInfo | undefined): string {
  if (!bridge) return "Matrix";
  const { id, displayname } = bridge.protocol;
  return displayname ?? id.charAt(0).toUpperCase() + id.slice(1);
}

// ── Build ────────────────────────────────────────────────────────────────────

export function build_chat_tree(rooms: RoomRecord[], overrides: LayoutOverrides = {}): ChatNode[] {
  const by_id = new Map(rooms.map((room) => [room.id, room]));
  const nodes = new Map<string, ChatNode>();
  const add = (node: Omit<ChatNode, "position" | "unread" | "highlight">) => {
    if (!nodes.has(node.id)) nodes.set(node.id, { ...node, position: 0, unread: 0, highlight: 0 });
    return node.id;
  };

  const protocol_of = (room: RoomRecord) => room.bridge?.protocol.id ?? MATRIX;
  const platform = (room: RoomRecord) =>
    add({ id: platform_id(protocol_of(room)), parent_id: null, kind: "platform", name: platform_name(room.bridge) });
  const server = (room: RoomRecord, network: NonNullable<BridgeInfo["network"]>) =>
    add({
      id: `server:${protocol_of(room)}:${network.id}`,
      parent_id: platform(room),
      kind: "server",
      name: network.displayname ?? network.id,
    });
  const bucket = (room: RoomRecord) => {
    const direct = room.is_direct;
    const label = direct ? "Direct" : protocol_of(room) === MATRIX ? "Rooms" : "Groups";
    return add({ id: `bucket:${protocol_of(room)}:${direct ? "direct" : "groups"}`, parent_id: platform(room), kind: "bucket", name: label });
  };

  // The network a room belongs to: its own, or the nearest bridged space above it that has one.
  const network_of = (room: RoomRecord, seen = new Set<string>()): BridgeInfo["network"] => {
    if (room.bridge?.network) return room.bridge.network;
    for (const parent_id of room.parent_spaces) {
      const parent = by_id.get(parent_id);
      if (!parent || seen.has(parent_id) || protocol_of(parent) !== protocol_of(room)) continue;
      seen.add(parent_id);
      const found = network_of(parent, seen);
      if (found) return found;
    }
    return undefined;
  };

  // Where a room or space sits. Spaces are placed lazily, so a space only shows once something is under it.
  const placing = new Set<string>();
  const place_space = (space: RoomRecord): string | null => {
    const id = `space:${space.id}`;
    if (nodes.has(id)) return id;
    if (placing.has(space.id)) return null;
    placing.add(space.id);
    const parent_id = container_of(space);
    placing.delete(space.id);
    return add({ id, parent_id, kind: "space", name: space.name, room_id: space.id });
  };
  const container_of = (room: RoomRecord): string => {
    if (room.bridge) {
      // A bridged room hangs off its network; a bridge's own per-login space is skipped as a level.
      const network = network_of(room);
      return network ? server(room, network) : bucket(room);
    }
    for (const parent_id of room.parent_spaces) {
      const parent = by_id.get(parent_id);
      if (!parent?.is_space) continue;
      if (parent.bridge) continue;
      const placed = place_space(parent);
      if (placed) return placed;
    }
    return room.is_space ? platform(room) : bucket(room);
  };

  for (const room of rooms) {
    if (room.is_space) continue;
    const parent_id = container_of(room);
    nodes.set(`room:${room.id}`, {
      id: `room:${room.id}`,
      parent_id,
      position: 0,
      kind: "room",
      name: room.name,
      room_id: room.id,
      unread: room.unread,
      highlight: room.highlight,
    });
  }

  apply_overrides(nodes, overrides);
  order_siblings(nodes, overrides);
  roll_up_counts(nodes);
  return [...nodes.values()];
}

// ── Overrides ────────────────────────────────────────────────────────────────

function apply_overrides(nodes: Map<string, ChatNode>, overrides: LayoutOverrides) {
  for (const folder of overrides.folders ?? [])
    nodes.set(folder.id, { ...folder, kind: "folder", unread: 0, highlight: 0 });
  for (const [id, move] of Object.entries(overrides.moves ?? {})) {
    const node = nodes.get(id);
    if (!node) continue;
    if (move.parent_id !== null && (!nodes.has(move.parent_id) || is_under(nodes, move.parent_id, id))) continue;
    node.parent_id = move.parent_id;
  }
  for (const [id, name] of Object.entries(overrides.names ?? {})) {
    const node = nodes.get(id);
    if (node && name.trim()) node.name = name.trim();
  }
  for (const id of overrides.hidden ?? []) remove_subtree(nodes, id);
  // A folder the user made stays when empty; a container the rooms made goes when hiding empties it.
  let pruned = true;
  while (pruned) {
    pruned = false;
    const parents = new Set([...nodes.values()].map((node) => node.parent_id));
    for (const node of nodes.values())
      if (node.kind !== "room" && node.kind !== "folder" && !parents.has(node.id)) {
        nodes.delete(node.id);
        pruned = true;
      }
  }
  // A node whose parent went missing (a folder removed, a cycle in saved data) rises to the top.
  for (const node of nodes.values()) if (node.parent_id !== null && !nodes.has(node.parent_id)) node.parent_id = null;
}

function is_under(nodes: Map<string, ChatNode>, id: string, ancestor_id: string): boolean {
  const seen = new Set<string>();
  for (let at: string | null = id; at !== null && !seen.has(at); at = nodes.get(at)?.parent_id ?? null) {
    if (at === ancestor_id) return true;
    seen.add(at);
  }
  return false;
}

function remove_subtree(nodes: Map<string, ChatNode>, id: string) {
  if (!nodes.delete(id)) return;
  for (const node of nodes.values()) if (node.parent_id === id) remove_subtree(nodes, node.id);
}

// ── Order and counts ─────────────────────────────────────────────────────────

function order_siblings(nodes: Map<string, ChatNode>, overrides: LayoutOverrides) {
  const moved = overrides.moves ?? {};
  const groups = new Map<string | null, ChatNode[]>();
  for (const node of nodes.values()) groups.set(node.parent_id, [...(groups.get(node.parent_id) ?? []), node]);
  for (const siblings of groups.values()) {
    siblings.sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        Number(b.id === platform_id(MATRIX)) - Number(a.id === platform_id(MATRIX)) ||
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
    );
    // Rows the user placed go back to the slot they chose; the rest keep their order around them.
    const placed = siblings
      .filter((node) => moved[node.id] || node.kind === "folder")
      .map((node) => ({ node, at: moved[node.id]?.position ?? node.position }))
      .sort((a, b) => a.at - b.at);
    const order = siblings.filter((node) => !placed.some((each) => each.node === node));
    for (const { node, at } of placed) order.splice(Math.min(Math.max(0, at), order.length), 0, node);
    order.forEach((node, index) => (node.position = index));
  }
}

function roll_up_counts(nodes: Map<string, ChatNode>) {
  for (const node of nodes.values()) {
    if (node.kind !== "room") continue;
    const seen = new Set([node.id]);
    for (let at = node.parent_id; at !== null && !seen.has(at); at = nodes.get(at)?.parent_id ?? null) {
      const parent = nodes.get(at);
      if (!parent) break;
      seen.add(at);
      parent.unread += node.unread;
      parent.highlight += node.highlight;
    }
  }
}
