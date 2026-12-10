import { EventEmitter } from "node:events";
import { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in for matrix-js-sdk's client: it logs in, syncs when told, and keeps account data.
class FakeClient extends EventEmitter {
  static made: FakeClient[] = [];
  account = new Map<string, unknown>();
  rooms: unknown[] = [];
  started = false;
  logged_out = false;
  readonly options: Record<string, unknown>;
  constructor(options: Record<string, unknown>) {
    super();
    this.options = options;
    FakeClient.made.push(this);
  }
  loginRequest = async () => ({ user_id: "@me:example.org", access_token: "token", device_id: "DEVICE" });
  startClient = async () => void (this.started = true);
  stopClient = () => void (this.started = false);
  logout = async () => void (this.logged_out = true);
  getRooms = () => this.rooms;
  getAccountData = (type: string) => (this.account.has(type) ? { getContent: () => this.account.get(type) } : undefined);
  setAccountData = async (type: string, content: unknown) => void this.account.set(type, content);
  sent: unknown[] = [];
  receipts: unknown[] = [];
  scrolled = 0;
  getRoom = (id: string) => (this.rooms as { roomId: string }[]).find((room) => room.roomId === id) ?? null;
  mxcUrlToHttp = (mxc: string) => (mxc === "mxc://x/none" ? null : `https://m.example.org/media/${mxc.slice(6)}`);
  getAccessToken = () => "token";
  scrollback = async () => void (this.scrolled += 1);
  sendMessage = async (_room: string, content: unknown) => (this.sent.push(content), { event_id: "$sent" });
  sendReadReceipt = async (event: unknown) => void this.receipts.push(event);
}

vi.mock("matrix-js-sdk", () => ({
  ClientEvent: { Sync: "sync" },
  Direction: { Backward: "b" },
  RoomEvent: { Timeline: "Room.timeline" },
  createClient: (options: Record<string, unknown>) => new FakeClient(options),
}));

const { matrix_service, chat_services } = await import("../src/server/matrix.ts");
const { CHAT_TREE_EVENT, MATRIX_STATUS_EVENT } = await import("../src/shared/matrix/api.ts");

function context(side = new DatabaseSync(":memory:")) {
  const emitted: [string, unknown][] = [];
  return {
    emitted,
    side,
    context: { device_name: "test", side_database: () => side, emit: (name: string, data: unknown) => emitted.push([name, data]) } as never,
  };
}

const text_event = (id: string, body: string) => ({
  getId: () => id,
  getSender: () => "@a:x",
  getTs: () => 1,
  getType: () => "m.room.message",
  getContent: () => ({ msgtype: "m.text", body }),
  isRedacted: () => false,
  sender: { name: "Ann" },
});
const room = (id: string, events = [text_event("$1", "hi"), { ...text_event("$2", ""), getType: () => "m.room.member" }]) => ({
  roomId: id,
  findEventById: (event_id: string) => events.find((event) => event.getId() === event_id),
  getLiveTimeline: () => ({ getEvents: () => events, getPaginationToken: () => (events.length > 1 ? "token" : null) }),
  name: id,
  getMyMembership: () => "join",
  isSpaceRoom: () => false,
  getUnreadNotificationCount: () => 0,
  currentState: { getStateEvents: () => [] },
});

beforeEach(() => void (FakeClient.made = []));

describe("matrix_service", () => {
  it("signs in, syncs into a tree, keeps the layout and signs out", async () => {
    const { context: host, emitted, side } = context();
    const matrix = matrix_service(host);
    expect((await matrix.methods.get_matrix_status()).state).toBe("signed_out");
    await expect(matrix.methods.set_chat_layout({})).rejects.toThrow();
    await expect(matrix.methods.mark_read("!a")).rejects.toThrow();
    await expect(matrix.methods.get_media_thumbnail("mxc://x/y")).rejects.toThrow();

    const status = await matrix.methods.sign_in_matrix("matrix.example.org", " me ", "secret");
    expect(status).toMatchObject({ state: "connecting", user_id: "@me:example.org", homeserver: "https://matrix.example.org" });
    const client = FakeClient.made.at(-1)!;
    expect(client.started).toBe(true);

    client.rooms = [room("!a")];
    client.emit("sync", "PREPARED", null, undefined);
    expect((await matrix.methods.get_matrix_status()).state).toBe("syncing");
    expect((await matrix.methods.list_chat_tree()).map((node) => node.id)).toEqual(["platform:matrix", "bucket:matrix:groups", "room:!a"]);
    const tree_events = emitted.filter(([name]) => name === CHAT_TREE_EVENT).length;
    client.emit("sync", "SYNCING", null, undefined);
    expect(emitted.filter(([name]) => name === CHAT_TREE_EVENT).length).toBe(tree_events);

    expect(await matrix.methods.list_messages("!a")).toMatchObject({ has_more: true, messages: [{ id: "$1", body: "hi" }] });
    await matrix.methods.list_messages("!a", true);
    expect(client.scrolled).toBe(1);
    await expect(matrix.methods.list_messages("!nope")).rejects.toThrow();
    expect(await matrix.methods.send_message("!a", " yo ", "$1")).toBe("$sent");
    expect(client.sent.at(-1)).toEqual({ msgtype: "m.text", body: "yo", "m.relates_to": { "m.in_reply_to": { event_id: "$1" } } });
    await matrix.methods.send_message("!a", "plain");
    expect(client.sent.at(-1)).toEqual({ msgtype: "m.text", body: "plain" });
    await expect(matrix.methods.send_message("!a", "  ")).rejects.toThrow();
    const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).endsWith("/bad") ? new Response("", { status: 404 }) : new Response(new Uint8Array([1, 2]), { headers: { "content-type": "image/png" } }),
    );
    expect(await matrix.methods.get_media_thumbnail("mxc://x/cat")).toBe("data:image/png;base64,AQI=");
    await matrix.methods.get_media_thumbnail("mxc://x/cat");
    expect(fetched).toHaveBeenCalledTimes(1);
    await expect(matrix.methods.get_media_thumbnail("mxc://x/bad")).rejects.toThrow("404");
    await expect(matrix.methods.get_media_thumbnail("https://x/y")).rejects.toThrow();
    await expect(matrix.methods.get_media_thumbnail("mxc://x/none")).rejects.toThrow();
    fetched.mockRestore();
    await matrix.methods.mark_read("!a");
    expect(client.receipts).toHaveLength(1);
    const live = room("!a");
    client.emit("Room.timeline", text_event("$9", "new"), live, false, false, { liveEvent: true });
    client.emit("Room.timeline", text_event("$8", "old"), live, true, false, { liveEvent: false });
    client.emit("Room.timeline", { ...text_event("$7", ""), getType: () => "m.room.member" }, live, false, false, { liveEvent: true });
    expect(emitted.filter(([name]) => name === "chat_messages")).toEqual([["chat_messages", { room_id: "!a", messages: [expect.objectContaining({ id: "$9", body: "new" })] }]]);

    await matrix.methods.set_chat_layout({ names: { "room:!a": "Renamed" } });
    expect(await matrix.methods.get_chat_layout()).toEqual({ names: { "room:!a": "Renamed" } });
    expect((await matrix.methods.list_chat_tree()).find((node) => node.id === "room:!a")?.name).toBe("Renamed");

    client.emit("sync", "ERROR", null, { error: { message: "gone" } });
    expect(await matrix.methods.get_matrix_status()).toMatchObject({ state: "failed", error: "gone" });

    // A second start on the same profile picks the saved session up.
    const again = matrix_service(context(side).context);
    await vi.waitFor(() => expect(FakeClient.made.at(-1)!.options.accessToken).toBe("token"));
    again.stop();

    await matrix.methods.sign_out_matrix();
    expect(client.logged_out).toBe(true);
    expect(await matrix.methods.list_chat_tree()).toEqual([]);
    expect(emitted.at(-1)).toEqual([CHAT_TREE_EVENT, []]);
    expect(emitted.some(([name]) => name === MATRIX_STATUS_EVENT)).toBe(true);
    const made = FakeClient.made.length;
    matrix_service(context(side).context);
    expect(FakeClient.made.length).toBe(made);
  });

  it("serves its calls as the matrix host table", () => {
    const services = chat_services(context().context);
    expect(Object.keys(services.tables?.matrix?.methods ?? {})).toContain("list_chat_tree");
    void services.stop();
  });
});
