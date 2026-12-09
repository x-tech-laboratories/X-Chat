// The page's calls typed with X-Chat's own, on whichever host the base app started the page.

import { page_hooks } from "@x-tech-laboratories/x-app/app/web/page";

import type { AppMethods } from "../app.ts";

export const { calls, page, use_data, use_settings } = page_hooks<AppMethods>();
