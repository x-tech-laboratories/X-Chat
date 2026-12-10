// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { TimelineMessage } from "../src/shared/matrix/messages.ts";

const listeners = new Map<string, (data: unknown) => void>();
const message = (id: string, extra: Partial<TimelineMessage> = {}): TimelineMessage => ({
  id,
  sender: "@a:x",
  sender_name: "Ann",
  ts: 0,
  kind: "text",
  body: `body ${id}`,
  media: null,
  reply_to: null,
  ...extra,
});
const table = {
  get_matrix_status: vi.fn(async () => ({ state: "syncing", homeserver: null, user_id: "@me:x", error: null })),
  list_chat_tree: vi.fn(async () => []),
  list_messages: vi.fn(async (_room: string, older?: boolean) => ({
    messages: older
      ? [message("$0"), message("$1")]
      : [
          message("$1", { reply_to: { id: "$0", sender_name: "Bob", body: "first" } }),
          message("$2", { kind: "image", body: "cat.png", media: { mxc: "mxc://x/cat", mimetype: null, width: null, height: null } }),
          message("$3", { kind: "emote", body: "waves" }),
          message("$6", { kind: "image", body: "", media: { mxc: null, mimetype: null, width: null, height: null } }),
          message("$4", { kind: "encrypted", body: "Encrypted" }),
        ],
    has_more: !older,
  })),
  mark_read: vi.fn(async () => undefined),
  send_message: vi.fn(async () => "$sent"),
  get_media_thumbnail: vi.fn(async () => "data:image/png;base64,AQI="),
};
vi.mock("@x-tech-laboratories/x-app/app/web/page", () => ({
  host_table: () => table,
  page: () => ({ on_event: (name: string, listener: (data: unknown) => void) => listeners.set(name, listener) }),
}));

const { ChatRoom, merge_messages } = await import("../src/web/chats/ChatRoom.tsx");

afterEach(cleanup);

describe("ChatRoom", () => {
  it("shows messages, pictures and replies, takes new ones, loads older ones and sends", async () => {
    render(<ChatRoom room_id="!a" />);
    await screen.findByText("body $1");
    expect(screen.getByText("first")).toBeTruthy();
    expect(screen.getByText("* Ann waves")).toBeTruthy();
    expect(screen.getByText("Picture")).toBeTruthy();
    expect(await screen.findByRole("img", { name: "cat.png" })).toBeTruthy();
    expect(table.mark_read).toHaveBeenCalledWith("!a");

    act(() => listeners.get("chat_messages")?.({ room_id: "!a", messages: [message("$5"), message("$1")] }));
    act(() => listeners.get("chat_messages")?.({ room_id: "!b", messages: [message("$9")] }));
    expect(screen.getByText("body $5")).toBeTruthy();
    expect(screen.queryByText("body $9")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    expect(screen.getByText(/Replying to/)).toBeTruthy();
    const box = screen.getByLabelText("Message");
    fireEvent.change(box, { target: { value: " hello " } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(table.send_message).toHaveBeenCalledWith("!a", "hello", "$1"));
    await waitFor(() => expect(screen.queryByText(/Replying to/)).toBeNull());

    fireEvent.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.change(box, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(table.send_message).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Load older messages" }));
    await screen.findByText("body $0");
    expect(screen.queryByRole("button", { name: "Load older messages" })).toBeNull();
  });

  it("merges arriving messages without repeats", () => {
    expect(merge_messages([message("$1")], [message("$1"), message("$2")]).map((each) => each.id)).toEqual(["$1", "$2"]);
  });
});
