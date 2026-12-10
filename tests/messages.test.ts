import { describe, expect, it } from "vitest";

import { message_of, strip_reply_fallback, type EventLike } from "../src/shared/matrix/messages.ts";

export const fake_event = (id: string, content: Record<string, unknown>, extra: { type?: string; redacted?: boolean; failed?: boolean; name?: string } = {}): EventLike => ({
  getId: () => id,
  getSender: () => "@a:x",
  getTs: () => 5,
  getType: () => extra.type ?? "m.room.message",
  getContent: () => content,
  isRedacted: () => extra.redacted ?? false,
  isDecryptionFailure: () => extra.failed ?? false,
  sender: { name: extra.name ?? "Ann" },
});

describe("strip_reply_fallback", () => {
  it("drops the quoted lines before a reply", () => {
    expect(strip_reply_fallback("> <@b:x> hi\n> there\n\nhello")).toBe("hello");
    expect(strip_reply_fallback("plain")).toBe("plain");
  });
});

describe("message_of", () => {
  it("reads text, replies, images, stickers and files", () => {
    const original = fake_event("$1", { msgtype: "m.text", body: "hi" }, { name: "Bob" });
    const reply = fake_event("$2", { msgtype: "m.text", body: "> <@b:x> hi\n\nyo", "m.relates_to": { "m.in_reply_to": { event_id: "$1" } } });
    expect(message_of(reply, (id) => (id === "$1" ? original : undefined))).toMatchObject({
      kind: "text",
      body: "yo",
      sender_name: "Ann",
      reply_to: { id: "$1", sender_name: "Bob", body: "hi" },
    });
    expect(message_of(reply)?.reply_to).toEqual({ id: "$1", sender_name: "", body: "" });
    const image = message_of(fake_event("$3", { msgtype: "m.image", body: "cat.png", url: "mxc://x/cat", info: { mimetype: "image/png", w: 4, h: 3 } }));
    expect(image?.media).toEqual({ mxc: "mxc://x/cat", mimetype: "image/png", width: 4, height: 3 });
    expect(message_of(fake_event("$4", { body: "s", url: "mxc://x/s" }, { type: "m.sticker" }))?.kind).toBe("image");
    expect(message_of(fake_event("$5", { msgtype: "m.file", body: "f", file: { url: "mxc://x/e" } }))?.media).toEqual({ mxc: null, mimetype: null, width: null, height: null });
  });

  it("marks deleted and unreadable messages and skips everything else", () => {
    expect(message_of(fake_event("$1", {}, { redacted: true }))?.kind).toBe("redacted");
    expect(message_of(fake_event("$2", {}, { type: "m.room.encrypted" }))?.kind).toBe("encrypted");
    expect(message_of(fake_event("$3", { msgtype: "m.text", body: "x" }, { failed: true }))?.kind).toBe("encrypted");
    expect(message_of(fake_event("$4", { membership: "join" }, { type: "m.room.member" }))).toBeNull();
    expect(message_of(fake_event("$5", { msgtype: "m.text", body: "x", "m.relates_to": { rel_type: "m.replace" } }))).toBeNull();
    expect(message_of(fake_event("$6", { msgtype: "m.location", body: "x" }))).toBeNull();
    expect(message_of({ ...fake_event("", {}), getId: () => undefined })).toBeNull();
  });
});
