// The daemon's Matrix account: signs in, keeps one sync running, and tells every page when the chat tree changes.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { DatabaseSync } from "node:sqlite";

import type { HostContext, HostServices } from "@x-tech-laboratories/x-app/app/services";
import { ClientEvent, createClient, type MatrixClient } from "matrix-js-sdk";

import { CHAT_TREE_EVENT, MATRIX_STATUS_EVENT, matrix_method_names, type MatrixMethods, type MatrixStatus } from "../shared/matrix/api.ts";
import { build_chat_tree, LAYOUT_EVENT, type ChatNode, type LayoutOverrides } from "../shared/tree/build.ts";
import { room_records, type RoomLike } from "./matrix_rooms.ts";

// ── Session ──────────────────────────────────────────────────────────────────

interface Session {
  homeserver: string;
  user_id: string;
  access_token: string;
  device_id: string;
}

// The session lives in a side database of its own, which is never backed up or synced, since it holds the token.
function session_store(database: DatabaseSync) {
  database.exec("CREATE TABLE IF NOT EXISTS session (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)");
  return {
    read: (): Session | null => {
      const row = database.prepare("SELECT value FROM session WHERE id = 1").get() as { value: string } | undefined;
      return row ? (JSON.parse(row.value) as Session) : null;
    },
    write: (session: Session) => void database.prepare("INSERT OR REPLACE INTO session (id, value) VALUES (1, ?)").run(JSON.stringify(session)),
    clear: () => void database.prepare("DELETE FROM session").run(),
  };
}

// A homeserver address as typed: https:// added when no scheme is given, no trailing slash.
export function homeserver_url(typed: string): string {
  const trimmed = typed.trim().replace(/\/+$/, "");
  if (!trimmed) throw new Error("Give the homeserver's address, such as https://matrix.example.org.");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

// ── Service ──────────────────────────────────────────────────────────────────

export function matrix_service(context: HostContext) {
  const sessions = session_store(context.side_database("matrix"));
  let client: MatrixClient | null = null;
  let status: MatrixStatus = { state: "signed_out", homeserver: null, user_id: null, error: null };
  let tree: ChatNode[] = [];
  let tree_text = "[]";

  const set_status = (next: Partial<MatrixStatus>) => {
    status = { ...status, ...next };
    context.emit(MATRIX_STATUS_EVENT, status);
  };

  const layout = (): LayoutOverrides => (client?.getAccountData(LAYOUT_EVENT as never)?.getContent() as LayoutOverrides | undefined) ?? {};

  const rebuild = () => {
    if (!client) return;
    const direct = (client.getAccountData("m.direct" as never)?.getContent() ?? {}) as Record<string, unknown>;
    const next = build_chat_tree(room_records(client.getRooms() as unknown as RoomLike[], direct), layout());
    const text = JSON.stringify(next);
    if (text === tree_text) return;
    tree = next;
    tree_text = text;
    context.emit(CHAT_TREE_EVENT, tree);
  };

  const start = async (session: Session) => {
    const started = createClient({ baseUrl: session.homeserver, accessToken: session.access_token, userId: session.user_id, deviceId: session.device_id });
    client = started;
    set_status({ state: "connecting", homeserver: session.homeserver, user_id: session.user_id, error: null });
    started.on(ClientEvent.Sync, (state, _previous, data) => {
      if (client !== started) return;
      if (state === "ERROR") set_status({ state: "failed", error: data?.error?.message ?? "The homeserver could not be reached." });
      else if (state === "PREPARED" || state === "SYNCING") {
        if (status.state !== "syncing") set_status({ state: "syncing", error: null });
        rebuild();
      }
    });
    await started.startClient({ initialSyncLimit: 1, lazyLoadMembers: true });
  };

  const stop = () => {
    client?.stopClient();
    client?.removeAllListeners();
    client = null;
    tree = [];
    tree_text = "[]";
  };

  const methods: MatrixMethods = {
    get_matrix_status: async () => status,
    sign_in_matrix: async (homeserver, user, password) => {
      const base_url = homeserver_url(homeserver);
      const login = await createClient({ baseUrl: base_url }).loginRequest({
        type: "m.login.password",
        identifier: { type: "m.id.user", user: user.trim() },
        password,
        initial_device_display_name: `X-Chat on ${context.device_name}`,
      });
      stop();
      const session = { homeserver: base_url, user_id: login.user_id, access_token: login.access_token, device_id: login.device_id };
      sessions.write(session);
      await start(session);
      return status;
    },
    sign_out_matrix: async () => {
      const leaving = client;
      stop();
      sessions.clear();
      set_status({ state: "signed_out", homeserver: null, user_id: null, error: null });
      context.emit(CHAT_TREE_EVENT, []);
      await leaving?.logout(true).catch(() => undefined);
    },
    list_chat_tree: async () => tree,
    get_chat_layout: async () => layout(),
    set_chat_layout: async (next) => {
      if (!client) throw new Error("Sign in to Matrix first.");
      await client.setAccountData(LAYOUT_EVENT as never, next as never);
      rebuild();
    },
  };

  const saved = sessions.read();
  if (saved) void start(saved).catch((error: Error) => set_status({ state: "failed", error: error.message }));

  return { methods, stop };
}

export function chat_services(context: HostContext): HostServices {
  const matrix = matrix_service(context);
  const methods = matrix.methods as unknown as Record<string, unknown>;
  return {
    stop: matrix.stop,
    tables: { matrix: { methods: Object.fromEntries(matrix_method_names.map((name) => [name, methods[name]])) } },
  };
}
