// X-Chat as the base app runs it: its name, ports and files, and its features.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_app, type AppMethodsOf } from "@x-tech-laboratories/x-app/app/define";

import package_json from "../package.json" with { type: "json" };
import { notes_feature } from "./shared/notes/store.ts";

// ── App ──────────────────────────────────────────────────────────────────────

export const app = define_app({
  id: "x-chat",
  name: "X-Chat",
  env_prefix: "X_CHAT",
  version: package_json.version,
  summary: "Serves X-Chat as a web app and syncs its devices.",
  instructions: "X-Chat holds notes. Start with list_notes.",
  data_name: "notes",
  database_file: "chat.db",
  backup_prefix: "chat",
  ports: { server: 3925, peer: 3926 },
  server_example: "https://chat.example.org",
  features: [notes_feature],
});

// Every call the page can make, as it makes them.
export type AppMethods = AppMethodsOf<typeof app>;
