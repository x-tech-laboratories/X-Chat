// The calls on the daemon's Matrix account: signing in, how the connection stands, and the chat tree it builds.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { ApiSpec } from "@x-tech-laboratories/x-app/api_spec";

import type { ChatNode, LayoutOverrides } from "../tree/build.ts";
import type { MessagePage } from "./messages.ts";

// ── Shapes ───────────────────────────────────────────────────────────────────

export interface MatrixStatus {
  state: "signed_out" | "connecting" | "syncing" | "failed";
  homeserver: string | null;
  user_id: string | null;
  error: string | null;
}

// The event every page hears when the tree changes, carrying the new tree.
export const CHAT_TREE_EVENT = "chat_tree";
export const MATRIX_STATUS_EVENT = "matrix_status";

// ── Calls ────────────────────────────────────────────────────────────────────

export interface MatrixMethods {
  get_matrix_status(): Promise<MatrixStatus>;
  sign_in_matrix(homeserver: string, user: string, password: string): Promise<MatrixStatus>;
  sign_out_matrix(): Promise<void>;
  list_chat_tree(): Promise<ChatNode[]>;
  list_messages(room_id: string, older?: boolean): Promise<MessagePage>;
  send_message(room_id: string, text: string, reply_to?: string | null): Promise<string>;
  mark_read(room_id: string): Promise<void>;
  get_media_thumbnail(mxc: string, width?: number, height?: number): Promise<string>;
  get_chat_layout(): Promise<LayoutOverrides>;
  set_chat_layout(layout: LayoutOverrides): Promise<void>;
}

export const matrix_method_names = [
  "get_matrix_status",
  "sign_in_matrix",
  "sign_out_matrix",
  "list_chat_tree",
  "list_messages",
  "send_message",
  "mark_read",
  "get_media_thumbnail",
  "get_chat_layout",
  "set_chat_layout",
] as const satisfies readonly (keyof MatrixMethods)[];

const text = (description: string) => ({ type: "string", description });

export const matrix_api: ApiSpec<MatrixMethods> = {
  get_matrix_status: { description: "Whether the daemon is signed in to Matrix, as whom, on which homeserver, and whether it syncs.", params: [] },
  sign_in_matrix: {
    description: "Signs the daemon in to a Matrix homeserver with a password and starts syncing.",
    params: [
      { name: "homeserver", schema: text("The homeserver's address, such as https://matrix.example.org.") },
      { name: "user", schema: text("The user, such as @me:example.org or just me.") },
      { name: "password", schema: text("The account's password; only the session's token is kept.") },
    ],
  },
  sign_out_matrix: { description: "Signs the daemon out of Matrix and forgets its session.", params: [], destructive: true },
  list_chat_tree: {
    description: "Every chat as a tree: platform, then server or space, then chat, with the user's own layout and unread counts.",
    params: [],
  },
  list_messages: {
    description: "A chat's latest messages, oldest first, and whether older ones remain; older asks the homeserver for the next 30 back.",
    params: [
      { name: "room_id", schema: text("The chat's Matrix room id, as list_chat_tree gives it.") },
      { name: "older", schema: { type: "boolean", description: "Fetch the next older messages first." } },
    ],
  },
  send_message: {
    description: "Sends a text message to a chat, as a reply when reply_to names a message, and gives the new message's id.",
    params: [
      { name: "room_id", schema: text("The chat's Matrix room id.") },
      { name: "text", schema: text("The message.") },
      { name: "reply_to", schema: text("The id of the message this replies to, if any.") },
    ],
  },
  mark_read: { description: "Marks a chat read up to its latest message.", params: [{ name: "room_id", schema: text("The chat's Matrix room id.") }] },
  get_media_thumbnail: {
    description: "A picture from a chat, scaled down on the homeserver, as a data: URL.",
    params: [
      { name: "mxc", schema: text("The picture's mxc:// address, as list_messages gives it.") },
      { name: "width", schema: { type: "number", description: "The largest width wanted; 400 unless given." } },
      { name: "height", schema: { type: "number", description: "The largest height wanted; 400 unless given." } },
    ],
  },
  get_chat_layout: { description: "The user's own layout: folders, moves, names and hidden rows, as kept in Matrix account data.", params: [] },
  set_chat_layout: {
    description: "Replaces the user's own layout, which every Matrix session of theirs then shares.",
    params: [{ name: "layout", schema: { type: "object", description: "Folders, moves, names and hidden rows, as get_chat_layout gives them." } }],
  },
};
