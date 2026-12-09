// Starts the desktop app's daemon on the database and socket the window names, and ends the process once it stops.

import { run_daemon } from "@x-tech-laboratories/x-app/app/daemon";

import { app } from "../app.ts";
import { chat_services } from "../server/matrix.ts";

await run_daemon(app, process.env, { services: chat_services });
