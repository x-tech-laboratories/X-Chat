// The sections of the app, each a page with its own settings, in the order the sidebar lists them.

import type { AppChrome, AppPage } from "@x-tech-laboratories/x-app/app/web/app_page";

import { ChatsView } from "./chats/ChatsView.tsx";
import { ChatTree } from "./chats/ChatTree.tsx";

const room_of = (parts: readonly string[]) => (parts[0] === "chats" && parts[1] ? decodeURIComponent(parts[1]) : null);

export const pages: AppPage[] = [{ id: "chats", label: "Chats", view: (parts) => <ChatsView room_id={parts[0] ? decodeURIComponent(parts[0]) : null} /> }];

// The chat tree sits under the pages' rows in the sidebar, the picked chat lit up.
export const use_chrome = (parts: readonly string[]): AppChrome => ({ sidebar: <ChatTree selected_room={room_of(parts)} /> });
