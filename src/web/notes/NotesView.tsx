// The notes, and a field to add one.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useState } from "react";
import { PageHeading } from "@x-tech-laboratories/x-app/web/react/layout";
import { Loaded } from "@x-tech-laboratories/x-app/web/react/states";
import { attempt } from "@x-tech-laboratories/x-app/web/react/toasts";

import { calls, use_data } from "../api.ts";

// ── Notes ────────────────────────────────────────────────────────────────────

export function NotesView() {
  const notes = use_data((api) => api.list_notes());
  const [title, set_title] = useState("");

  return (
    <>
      <PageHeading title="Notes" />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          attempt(calls().add_note(title).then(() => set_title("")));
        }}
      >
        <input aria-label="New note" value={title} onChange={(event) => set_title(event.currentTarget.value)} />
        <button type="submit">Add note</button>
      </form>
      <Loaded resource={notes}>{(list) => <ul>{list.map((note) => <li key={note.id}>{note.title}</li>)}</ul>}</Loaded>
    </>
  );
}
