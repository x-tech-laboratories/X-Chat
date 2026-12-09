import { describe, expect, it } from "vitest";

import { build_chat_tree, type BridgeInfo, type ChatNode, type RoomRecord } from "../src/shared/tree/build.ts";

const room = (id: string, extra: Partial<RoomRecord> = {}): RoomRecord => ({
  id,
  name: id,
  is_space: false,
  is_direct: false,
  parent_spaces: [],
  unread: 0,
  highlight: 0,
  ...extra,
});
const discord = (guild?: string): BridgeInfo => ({
  protocol: { id: "discord", displayname: "Discord" },
  ...(guild ? { network: { id: guild, displayname: `Guild ${guild}` } } : {}),
});
const whatsapp: BridgeInfo = { protocol: { id: "whatsapp", displayname: "WhatsApp" } };

// Each node as "parent > name", in tree order, for readable assertions.
function outline(nodes: ChatNode[]): string[] {
  const lines: string[] = [];
  const walk = (parent_id: string | null, depth: number) => {
    for (const node of nodes.filter((each) => each.parent_id === parent_id).sort((a, b) => a.position - b.position)) {
      lines.push(`${"  ".repeat(depth)}${node.name}${node.unread ? ` (${node.unread})` : ""}`);
      walk(node.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines;
}

describe("build_chat_tree", () => {
  it("sorts rooms by platform, then server, then chat", () => {
    const tree = build_chat_tree([
      room("general", { bridge: discord("1"), unread: 2 }),
      room("memes", { bridge: discord("1"), unread: 1 }),
      room("Mum", { bridge: whatsapp, is_direct: true, unread: 4 }),
      room("Family", { bridge: whatsapp }),
      room("lobby"),
    ]);
    expect(outline(tree)).toEqual([
      "Matrix",
      "  Rooms",
      "    lobby",
      "Discord (3)",
      "  Guild 1 (3)",
      "    general (2)",
      "    memes (1)",
      "WhatsApp (4)",
      "  Direct (4)",
      "    Mum (4)",
      "  Groups",
      "    Family",
    ]);
  });

  it("nests Matrix spaces and skips a bridge's own login space", () => {
    const tree = build_chat_tree([
      room("org", { is_space: true, name: "Org" }),
      room("team", { is_space: true, name: "Team", parent_spaces: ["org"] }),
      room("standup", { parent_spaces: ["team"] }),
      room("login", { is_space: true, name: "WhatsApp login", bridge: whatsapp }),
      room("Mum", { bridge: whatsapp, is_direct: true, parent_spaces: ["login"] }),
      room("empty", { is_space: true, name: "Empty" }),
    ]);
    expect(outline(tree)).toEqual(["Matrix", "  Org", "    Team", "      standup", "WhatsApp", "  Direct", "    Mum"]);
  });

  it("takes a room's server from the bridged space above it", () => {
    const tree = build_chat_tree([
      room("guild", { is_space: true, name: "Guild", bridge: discord("9") }),
      room("chan", { bridge: discord(), parent_spaces: ["guild"] }),
    ]);
    expect(outline(tree)).toEqual(["Discord", "  Guild 9", "    chan"]);
  });

  it("survives spaces that contain each other", () => {
    const tree = build_chat_tree([
      room("a", { is_space: true, name: "A", parent_spaces: ["b"] }),
      room("b", { is_space: true, name: "B", parent_spaces: ["a"] }),
      room("r", { parent_spaces: ["a"] }),
    ]);
    expect(outline(tree)).toEqual(["Matrix", "  B", "    A", "      r"]);
  });

  it("applies the user's folders, moves, names and hidden rows", () => {
    const tree = build_chat_tree(
      [room("general", { bridge: discord("1") }), room("memes", { bridge: discord("1") }), room("lobby")],
      {
        folders: [{ id: "folder:fav", name: "Favourites", parent_id: null, position: 0 }],
        moves: { "room:general": { parent_id: "folder:fav", position: 0 }, "room:lobby": { parent_id: "room:lobby", position: 0 } },
        names: { "server:discord:1": "My guild" },
        hidden: ["room:memes"],
      },
    );
    expect(outline(tree)).toEqual(["Favourites", "  general", "Matrix", "  Rooms", "    lobby"]);
  });

  it("ignores a move into the row's own subtree", () => {
    const tree = build_chat_tree([room("general", { bridge: discord("1") })], {
      moves: { "platform:discord": { parent_id: "room:general", position: 0 } },
    });
    expect(outline(tree)).toEqual(["Discord", "  Guild 1", "    general"]);
  });
});
