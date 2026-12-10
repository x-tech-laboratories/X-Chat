// One chat: its messages, oldest at the top, older ones fetched on request, and a box to write and reply in.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import { attempt } from "@x-tech-laboratories/x-app/web/react/toasts";

import type { TimelineMessage } from "../../shared/matrix/messages.ts";
import { matrix, on_messages } from "./store.ts";

// ── Helpers ──────────────────────────────────────────────────────────────────

const time_of = (ts: number) => new Date(ts).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });

// New messages after the ones held, without repeating any.
export function merge_messages(held: TimelineMessage[], arriving: TimelineMessage[]): TimelineMessage[] {
  const known = new Set(held.map((message) => message.id));
  return [...held, ...arriving.filter((message) => !known.has(message.id))];
}

// ── Message ──────────────────────────────────────────────────────────────────

function Thumbnail({ message }: { message: TimelineMessage }) {
  const [src, set_src] = useState<string | null>(null);
  const mxc = message.media?.mxc;
  useEffect(() => {
    if (!mxc) return;
    let current = true;
    matrix()
      .get_media_thumbnail(mxc)
      .then((data) => current && set_src(data))
      .catch(() => undefined);
    return () => void (current = false);
  }, [mxc]);
  if (!src) return <span className="muted">{message.body || "Picture"}</span>;
  return <img className="chat-picture" src={src} alt={message.body} />;
}

function MessageRow({ message, on_reply }: { message: TimelineMessage; on_reply: () => void }) {
  return (
    <li className={`chat-message kind-${message.kind}`}>
      <div className="chat-message-head">
        <strong>{message.sender_name}</strong> <time className="muted">{time_of(message.ts)}</time>
        <button type="button" className="link" onClick={on_reply}>
          Reply
        </button>
      </div>
      {message.reply_to && (
        <blockquote className="chat-reply">
          <strong>{message.reply_to.sender_name}</strong> {message.reply_to.body}
        </blockquote>
      )}
      {message.kind === "image" ? (
        <Thumbnail message={message} />
      ) : (
        <p className={message.kind === "encrypted" || message.kind === "redacted" ? "chat-body muted" : "chat-body"}>
          {message.kind === "emote" ? `* ${message.sender_name} ${message.body}` : message.body}
        </p>
      )}
    </li>
  );
}

// ── Room ─────────────────────────────────────────────────────────────────────

export function ChatRoom({ room_id }: { room_id: string }) {
  const [messages, set_messages] = useState<TimelineMessage[]>([]);
  const [has_more, set_has_more] = useState(false);
  const [reply_to, set_reply_to] = useState<TimelineMessage | null>(null);
  const [text, set_text] = useState("");
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => {
    set_messages([]);
    set_reply_to(null);
    attempt(
      matrix()
        .list_messages(room_id)
        .then((page) => {
          set_messages(page.messages);
          set_has_more(page.has_more);
          return matrix().mark_read(room_id);
        }),
    );
    return on_messages((notice) => {
      if (notice.room_id !== room_id) return;
      set_messages((held) => merge_messages(held, notice.messages));
      void matrix().mark_read(room_id).catch(() => undefined);
    });
  }, [room_id]);

  useEffect(() => end.current?.scrollIntoView?.({ block: "end" }), [messages.length]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    attempt(
      matrix()
        .send_message(room_id, body, reply_to?.id ?? null)
        .then(() => {
          set_text("");
          set_reply_to(null);
        }),
    );
  };

  return (
    <div className="chat-room">
      <ol className="chat-timeline">
        {has_more && (
          <li>
            <button
              type="button"
              onClick={() =>
                attempt(
                  matrix()
                    .list_messages(room_id, true)
                    .then((page) => {
                      set_messages(page.messages);
                      set_has_more(page.has_more);
                    }),
                )
              }
            >
              Load older messages
            </button>
          </li>
        )}
        {messages.map((message) => (
          <MessageRow key={message.id} message={message} on_reply={() => set_reply_to(message)} />
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
      <form
        className="chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {reply_to && (
          <div className="chat-replying">
            Replying to <strong>{reply_to.sender_name}</strong>
            <button type="button" className="link" onClick={() => set_reply_to(null)}>
              Cancel
            </button>
          </div>
        )}
        <textarea
          aria-label="Message"
          rows={2}
          value={text}
          placeholder="Write a message"
          onChange={(event) => set_text(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}
