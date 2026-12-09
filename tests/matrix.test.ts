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
}

vi.mock("matrix-js-sdk", () => ({
  ClientEvent: { Sync: "sync" },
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

const room = (id: string) => ({
  roomId: id,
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
