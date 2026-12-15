// X-Chat as the base app runs it: its name, ports and files, and its features.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_app, type AppMethodsOf } from "@x-tech-laboratories/x-app/app/define";

import package_json from "../package.json" with { type: "json" };
import { matrix_api } from "./shared/matrix/api.ts";

// ── App ──────────────────────────────────────────────────────────────────────

export const app = define_app({
  id: "x-chat",
  name: "X-Chat",
  env_prefix: "X_CHAT",
  version: package_json.version,
  summary: "Serves X-Chat, a Matrix client that sorts chats by platform, server and channel.",
  instructions: "X-Chat is a Matrix client. get_matrix_status says whether it is signed in; list_chat_tree gives every chat by platform, then server or space, then chat.",
  data_name: "settings",
  database_file: "chat.db",
  backup_prefix: "chat",
  ports: { server: 3925, peer: 23926 },
  server_example: "https://chat.example.org",
  features: [],
  // The daemon is the Matrix client; a phone is a window onto one, since Android cannot keep it running.
  phone: "portal",
  host_tables: {
    matrix: { hosts: ["server", "desktop"], api: matrix_api, network: "any" },
  },
});

// Every call the page can make, as it makes them.
export type AppMethods = AppMethodsOf<typeof app>;
