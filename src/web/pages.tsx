// The sections of the app, each a page with its own settings, in the order the sidebar lists them.

import type { AppPage } from "@x-tech-laboratories/x-app/app/web/app_page";

import { NotesView } from "./notes/NotesView.tsx";

export const pages: AppPage[] = [{ id: "notes", label: "Notes", view: () => <NotesView /> }];
