import { describe, expect, it } from "vitest";

import { app } from "../src/app.ts";
import { homeserver_url } from "../src/server/matrix.ts";
import { bridge_of, room_records, type RoomLike, type StateEventLike } from "../src/server/matrix_rooms.ts";

const event = (content: Record<string, unknown>, state_key = ""): StateEventLike => ({ getContent: () => content, getStateKey: () => state_key });

function fake_room(id: string, extra: { space?: boolean; membership?: string; state?: Record<string, StateEventLike[]>; unread?: number } = {}): RoomLike {
  return {
    roomId: id,
    name: id.slice(1, 4),
    getMyMembership: () => extra.membership ?? "join",
    isSpaceRoom: () => extra.space ?? false,
    getUnreadNotificationCount: (kind) => (kind === "total" ? (extra.unread ?? 0) : 0),
    currentState: { getStateEvents: (type) => extra.state?.[type] ?? [] },
  };
}

describe("app", () => {
  it("serves the Matrix calls from the daemon and the server", () => {
    expect(app.host_tables?.matrix?.hosts).toEqual(["server", "desktop"]);
  });
});

describe("homeserver_url", () => {
  it("adds https and drops a trailing slash", () => {
    expect(homeserver_url(" matrix.example.org/ ")).toBe("https://matrix.example.org");
    expect(homeserver_url("http://localhost:8008")).toBe("http://localhost:8008");
    expect(() => homeserver_url("  ")).toThrow();
  });
});

describe("room_records", () => {
  it("reads bridge info, space children, direct chats and unread counts", () => {
    const guild = fake_room("!guild", {
      space: true,
      state: { "m.space.child": [event({ via: ["x"] }, "!chan"), event({}, "!gone")] },
    });
    const chan = fake_room("!chan", {
      unread: 3,
      state: { "m.bridge": [event({ protocol: { id: "discord" }, network: { id: "9", displayname: "Guild" } })] },
    });
    const dm = fake_room("!dm", { state: { "uk.half-shot.bridge": [event({ protocol: { id: "whatsapp" } })] } });
    const left = fake_room("!left", { membership: "leave" });
    const records = room_records([guild, chan, dm, left], { "@mum:x": ["!dm"] });
    expect(records.map((room) => room.id)).toEqual(["!guild", "!chan", "!dm"]);
    expect(records[1]).toMatchObject({ parent_spaces: ["!guild"], unread: 3, bridge: { network: { id: "9" } } });
    expect(records[2]).toMatchObject({ is_direct: true, bridge: { protocol: { id: "whatsapp" } } });
    expect(bridge_of(fake_room("!plain"))).toBeUndefined();
  });

  it("skips bridge events without a protocol and odd m.direct values", () => {
    const odd = fake_room("!odd", { state: { "m.bridge": [event({ network: { id: 1 } }), event({ protocol: { id: "telegram" }, network: { id: 5 } })] } });
    odd.name = "";
    const [record] = room_records([odd], { "@x:y": "!odd", "@z:y": [7, "!odd"] });
    expect(record).toMatchObject({ name: "!odd", is_direct: true, bridge: { protocol: { id: "telegram" } } });
    expect(record?.bridge?.network).toBeUndefined();
  });
});
