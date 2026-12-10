// The daemon's Matrix status and chat tree as the page holds them: loaded once, then kept current by the daemon's
// events, and shared by the sidebar's tree and the page.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useSyncExternalStore } from "react";
import { host_table, page } from "@x-tech-laboratories/x-app/app/web/page";

import { CHAT_TREE_EVENT, MATRIX_STATUS_EVENT, type MatrixMethods, type MatrixStatus } from "../../shared/matrix/api.ts";
import { CHAT_MESSAGES_EVENT, type ChatMessagesNotice } from "../../shared/matrix/messages.ts";
import type { ChatNode } from "../../shared/tree/build.ts";

// ── Store ────────────────────────────────────────────────────────────────────

export interface ChatState {
  status: MatrixStatus | null;
  tree: ChatNode[];
}

let state: ChatState = { status: null, tree: [] };
const listeners = new Set<() => void>();
const message_listeners = new Set<(notice: ChatMessagesNotice) => void>();
let started = false;

function set(next: Partial<ChatState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export function matrix(): MatrixMethods {
  const table = host_table<MatrixMethods>("matrix");
  if (!table) throw new Error("This page's host does not run X-Chat's Matrix client.");
  return table as unknown as MatrixMethods;
}

export async function refresh(): Promise<void> {
  const [status, tree] = await Promise.all([matrix().get_matrix_status(), matrix().list_chat_tree()]);
  set({ status, tree });
}

function start() {
  if (started) return;
  started = true;
  page().on_event?.(MATRIX_STATUS_EVENT, (status) => set({ status: status as MatrixStatus }));
  page().on_event?.(CHAT_TREE_EVENT, (tree) => set({ tree: tree as ChatNode[] }));
  page().on_event?.(CHAT_MESSAGES_EVENT, (notice) => {
    for (const listener of message_listeners) listener(notice as ChatMessagesNotice);
  });
  void refresh().catch(() => set({ status: { state: "failed", homeserver: null, user_id: null, error: "The daemon could not be reached." } }));
}

export function use_chat_state(): ChatState {
  start();
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

// Hears each message as it arrives in any chat, until the returned function is called.
export function on_messages(listener: (notice: ChatMessagesNotice) => void): () => void {
  start();
  message_listeners.add(listener);
  return () => void message_listeners.delete(listener);
}
