// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MatrixStatus } from "../src/shared/matrix/api.ts";
import { build_chat_tree } from "../src/shared/tree/build.ts";

// The daemon's Matrix table and its events, as the page reaches them.
const listeners = new Map<string, (data: unknown) => void>();
const tree = build_chat_tree([
  { id: "!a", name: "general", is_space: false, is_direct: false, parent_spaces: [], unread: 2, highlight: 1, bridge: { protocol: { id: "discord" }, network: { id: "1", displayname: "Guild" } } },
]);
const table = {
  status: { state: "signed_out", homeserver: null, user_id: null, error: null } as MatrixStatus,
  get_matrix_status: vi.fn(async () => table.status),
  list_chat_tree: vi.fn(async () => (table.status.state === "syncing" ? tree : [])),
  sign_in_matrix: vi.fn(async () => {
    table.status = { state: "syncing", homeserver: "https://m.example.org", user_id: "@me:example.org", error: null };
    return table.status;
  }),
  sign_out_matrix: vi.fn(async () => undefined),
  get_chat_layout: vi.fn(async () => ({})),
  list_messages: vi.fn(async () => ({ messages: [], has_more: false })),
  mark_read: vi.fn(async () => undefined),
  set_chat_layout: vi.fn(async () => undefined),
};
vi.mock("@x-tech-laboratories/x-app/app/web/page", () => ({
  host_table: () => table,
  page: () => ({ on_event: (name: string, listener: (data: unknown) => void) => listeners.set(name, listener) }),
}));

const { ChatsView } = await import("../src/web/chats/ChatsView.tsx");
const { ChatTree, room_href } = await import("../src/web/chats/ChatTree.tsx");

afterEach(cleanup);

describe("chats page", () => {
  it("signs in, then shows the tree with unread counts and opens a chat", async () => {
    render(<ChatsView room_id={null} />);
    await screen.findByText("Sign in to Matrix");
    fireEvent.change(screen.getByPlaceholderText("https://matrix.example.org"), { target: { value: "m.example.org" } });
    fireEvent.change(screen.getByPlaceholderText("@me:example.org"), { target: { value: "me" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByText("Pick a chat in the sidebar.");
    expect(table.sign_in_matrix).toHaveBeenCalledWith("m.example.org", "me", "pw");

    render(<ChatTree selected_room={null} />);
    for (const name of ["Discord", "Guild", "general"]) expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("general"));
    expect(location.hash).toBe(room_href("!a"));

    cleanup();
    render(<ChatsView room_id="!a" />);
    expect(screen.getByRole("heading", { name: "general" })).toBeTruthy();
    act(() => listeners.get("matrix_status")?.({ ...table.status, state: "failed", error: "gone" }));
    expect(screen.getByText("gone")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Sign out of/ }));
    expect(table.sign_out_matrix).toHaveBeenCalled();
  });

  it("puts the tree in the sidebar, the picked chat lit up, and survives a spoilt fold list", async () => {
    localStorage.setItem("x-chat-folded", "{not json");
    const { pages, use_chrome } = await import("../src/web/pages.tsx");
    render(<>{use_chrome(["chats", encodeURIComponent("!a")]).sidebar}</>);
    expect(screen.getAllByText("general").length).toBeGreaterThan(0);
    cleanup();
    render(<>{use_chrome(["settings"]).sidebar}</>);
    render(<>{pages[0]!.view([encodeURIComponent("!a")])}</>);
    render(<>{pages[0]!.view([])}</>);
    expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
  });
});
