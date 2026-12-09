// Reads a Matrix client's joined rooms into the plain records the chat tree is built from.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { BridgeInfo, RoomRecord } from "../shared/tree/build.ts";

// ── Types ────────────────────────────────────────────────────────────────────

// The little of matrix-js-sdk's Room and MatrixEvent this reads, so tests can hand in plain objects.
export interface StateEventLike {
  getContent(): Record<string, unknown>;
  getStateKey(): string | undefined;
}
export interface RoomLike {
  roomId: string;
  name: string;
  getMyMembership(): string;
  isSpaceRoom(): boolean;
  getUnreadNotificationCount(kind: "total" | "highlight"): number;
  currentState: { getStateEvents(type: string): StateEventLike[] };
}

const BRIDGE_EVENTS = ["m.bridge", "uk.half-shot.bridge"];

// ── Records ──────────────────────────────────────────────────────────────────

// The first bridge state event with a protocol, as a BridgeInfo.
export function bridge_of(room: RoomLike): BridgeInfo | undefined {
  for (const type of BRIDGE_EVENTS)
    for (const event of room.currentState.getStateEvents(type)) {
      const content = event.getContent() as { protocol?: { id?: unknown }; network?: { id?: unknown } };
      if (typeof content.protocol?.id !== "string") continue;
      const network = typeof content.network?.id === "string" ? (content.network as BridgeInfo["network"]) : undefined;
      return { protocol: content.protocol as BridgeInfo["protocol"], ...(network ? { network } : {}) };
    }
  return undefined;
}

// Rooms the account has joined, each with the spaces listing it as a child and whether m.direct names it.
export function room_records(rooms: readonly RoomLike[], direct: Record<string, unknown> = {}): RoomRecord[] {
  const joined = rooms.filter((room) => room.getMyMembership() === "join");
  const direct_ids = new Set(Object.values(direct).flatMap((ids) => (Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [])));
  const parents = new Map<string, string[]>();
  for (const space of joined) {
    if (!space.isSpaceRoom()) continue;
    for (const child of space.currentState.getStateEvents("m.space.child")) {
      const child_id = child.getStateKey();
      // A child event with no via is a removed child.
      if (!child_id || !Array.isArray(child.getContent().via)) continue;
      parents.set(child_id, [...(parents.get(child_id) ?? []), space.roomId]);
    }
  }
  return joined.map((room) => {
    const bridge = bridge_of(room);
    return {
      id: room.roomId,
      name: room.name || room.roomId,
      is_space: room.isSpaceRoom(),
      is_direct: direct_ids.has(room.roomId),
      ...(bridge ? { bridge } : {}),
      parent_spaces: parents.get(room.roomId) ?? [],
      unread: room.getUnreadNotificationCount("total"),
      highlight: room.getUnreadNotificationCount("highlight"),
    };
  });
}
