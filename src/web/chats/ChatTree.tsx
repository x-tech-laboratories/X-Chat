// The sidebar's tree of chats: platform, then server or space, then chat, with unread counts, folded rows remembered
// on this device and rows dragged into the user's own layout.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useState } from "react";
import { Tree } from "@x-tech-laboratories/x-app/web/react/tree";
import { attempt } from "@x-tech-laboratories/x-app/web/react/toasts";

import type { ChatNode } from "../../shared/tree/build.ts";
import { matrix, use_chat_state } from "./store.ts";

// ── Helpers ──────────────────────────────────────────────────────────────────

const FOLDED_KEY = "x-chat-folded";

function read_folded(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FOLDED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export const room_href = (room_id: string) => `#/chats/${encodeURIComponent(room_id)}`;

// ── Tree ─────────────────────────────────────────────────────────────────────

export function ChatTree({ selected_room }: { selected_room: string | null }) {
  const { tree } = use_chat_state();
  const [folded, set_folded] = useState(read_folded);

  if (tree.length === 0) return null;
  return (
    <Tree<ChatNode>
      items={tree}
      label="Chats"
      collapsed={folded}
      on_collapsed_change={(next) => {
        set_folded(next);
        try {
          localStorage.setItem(FOLDED_KEY, JSON.stringify([...next]));
        } catch {
          // Folding still works for this visit.
        }
      }}
      name_of={(node) => node.name}
      render_item={(node) => node.name}
      render_extra={(node) =>
        node.unread > 0 ? <span className={node.highlight > 0 ? "badge accent" : "badge"}>{node.unread}</span> : null
      }
      selected_id={selected_room ? `room:${selected_room}` : null}
      on_select={(node) => {
        if (node.room_id && node.kind === "room") location.hash = room_href(node.room_id);
      }}
      allow_inside
      can_drop={(_dragged, target, placement) => placement !== "inside" || target.kind !== "room"}
      on_move={(node, move) =>
        attempt(
          matrix()
            .get_chat_layout()
            .then((layout) => matrix().set_chat_layout({ ...layout, moves: { ...layout.moves, [node.id]: move } })),
        )
      }
    />
  );
}
