import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import { app } from "../src/app.ts";

describe("notes", () => {
  it("adds a note and lists it", () => {
    const database = new DatabaseSync(":memory:");
    app.open_store(database);
    const methods = app.bind_methods(() => database, () => undefined);

    const id = methods.add_note("Groceries");

    expect(methods.list_notes()).toEqual([{ id, title: "Groceries" }]);
  });
});
