// Notes, each a title, as the example feature: its table, its calls and what each call does for other programs.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_feature } from "@x-tech-laboratories/x-app/app/define";
import type { SqlDatabase } from "@x-tech-laboratories/x-app/sql";

// ── Notes ────────────────────────────────────────────────────────────────────

export interface Note {
  id: string;
  title: string;
}

export const notes_feature = define_feature({
  id: "notes",
  // Each step runs once, in order; a released step is never edited, only followed by a new one.
  migrations: ["CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT NOT NULL)"],
  tables: [{ name: "notes", key_columns: ["id"] }],
  methods: {
    list_notes: (database: SqlDatabase): Note[] => database.prepare("SELECT id, title FROM notes ORDER BY title").all() as unknown as Note[],
    add_note: (database: SqlDatabase, title: string): string => {
      const id = crypto.randomUUID();
      database.prepare("INSERT INTO notes (id, title) VALUES (?, ?)").run(id, title.trim() || "Note");
      return id;
    },
    remove_note: (database: SqlDatabase, id: string): void => void database.prepare("DELETE FROM notes WHERE id = ?").run(id),
  },
  api: {
    list_notes: { description: "Every note, by title.", params: [] },
    add_note: { description: "Adds a note and gives its id.", params: [{ name: "title", schema: { type: "string", description: "The note's title." } }] },
    remove_note: { description: "Removes a note.", params: [{ name: "id", schema: { type: "string", description: "The note's id, as list_notes gives it." } }] },
  },
});
