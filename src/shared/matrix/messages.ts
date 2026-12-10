// A chat's messages as the page draws them, read from Matrix events by the daemon.

// ── Types ────────────────────────────────────────────────────────────────────

export type MessageKind = "text" | "notice" | "emote" | "image" | "file" | "encrypted" | "redacted";

export interface MessageMedia {
  // The mxc:// address, which the daemon fetches for the page; null for media only the encrypted form of which is known.
  mxc: string | null;
  mimetype: string | null;
  width: number | null;
  height: number | null;
}

export interface TimelineMessage {
  id: string;
  sender: string;
  sender_name: string;
  ts: number;
  kind: MessageKind;
  body: string;
  media: MessageMedia | null;
  reply_to: { id: string; sender_name: string; body: string } | null;
}

export interface MessagePage {
  messages: TimelineMessage[];
  // Whether older messages remain on the homeserver.
  has_more: boolean;
}

// The event every page hears as messages arrive in a chat.
export const CHAT_MESSAGES_EVENT = "chat_messages";
export interface ChatMessagesNotice {
  room_id: string;
  messages: TimelineMessage[];
}

// ── Reading events ───────────────────────────────────────────────────────────

// The little of matrix-js-sdk's MatrixEvent this reads.
export interface EventLike {
  getId(): string | undefined;
  getSender(): string | undefined;
  getTs(): number;
  getType(): string;
  getContent(): Record<string, unknown>;
  isRedacted(): boolean;
  isDecryptionFailure?(): boolean;
  sender?: { name?: string } | null;
}

const KINDS: Record<string, MessageKind> = {
  "m.text": "text",
  "m.notice": "notice",
  "m.emote": "emote",
  "m.image": "image",
  "m.file": "file",
  "m.video": "file",
  "m.audio": "file",
};

// A reply's body without the quoted lines Matrix puts before it for clients that cannot show replies.
export function strip_reply_fallback(body: string): string {
  const lines = body.split("\n");
  if (!lines[0]?.startsWith("> ")) return body;
  let at = 0;
  while (at < lines.length && lines[at]!.startsWith(">")) at += 1;
  if (lines[at] === "") at += 1;
  return lines.slice(at).join("\n");
}

const number_or_null = (value: unknown) => (typeof value === "number" ? value : null);

function media_of(content: Record<string, unknown>): MessageMedia {
  const info = (content.info ?? {}) as Record<string, unknown>;
  return {
    mxc: typeof content.url === "string" ? content.url : null,
    mimetype: typeof info.mimetype === "string" ? info.mimetype : null,
    width: number_or_null(info.w),
    height: number_or_null(info.h),
  };
}

// The id of the event an event replies to, if it is a reply.
export function reply_id_of(event: EventLike): string | null {
  const relates = event.getContent()["m.relates_to"] as { "m.in_reply_to"?: { event_id?: unknown } } | undefined;
  const id = relates?.["m.in_reply_to"]?.event_id;
  return typeof id === "string" ? id : null;
}

// Whether an event is an edit of another, which the edited message already shows.
export function is_edit(event: EventLike): boolean {
  const relates = event.getContent()["m.relates_to"] as { rel_type?: unknown } | undefined;
  return relates?.rel_type === "m.replace";
}

// An event as a message, or null for events that are not messages, such as state changes and edits.
export function message_of(event: EventLike, find: (id: string) => EventLike | undefined = () => undefined): TimelineMessage | null {
  const id = event.getId();
  const type = event.getType();
  if (!id || is_edit(event)) return null;
  const base = {
    id,
    sender: event.getSender() ?? "",
    sender_name: event.sender?.name || event.getSender() || "",
    ts: event.getTs(),
    media: null,
    reply_to: null,
  };
  if (event.isRedacted()) return { ...base, kind: "redacted", body: "Message deleted" };
  if (type === "m.room.encrypted" || event.isDecryptionFailure?.())
    return { ...base, kind: "encrypted", body: "Encrypted message that this device cannot read yet" };
  if (type !== "m.room.message" && type !== "m.sticker") return null;

  const content = event.getContent();
  const kind = type === "m.sticker" ? "image" : KINDS[String(content.msgtype)];
  if (!kind) return null;
  const body = strip_reply_fallback(typeof content.body === "string" ? content.body : "");
  const reply_id = reply_id_of(event);
  const replied = reply_id ? find(reply_id) : undefined;
  return {
    ...base,
    kind,
    body,
    media: kind === "image" || kind === "file" ? media_of(content) : null,
    reply_to: reply_id
      ? {
          id: reply_id,
          sender_name: replied?.sender?.name || replied?.getSender() || "",
          body: replied ? strip_reply_fallback(String(replied.getContent().body ?? "")) : "",
        }
      : null,
  };
}
