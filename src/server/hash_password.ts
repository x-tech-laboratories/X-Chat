// Adds or replaces a user's line in the accounts file X_CHAT_PASSWORD_HASH_FILE names, asking at a terminal so the
// password never lands in argv or shell history.

import { hash_password_command } from "@x-tech-laboratories/x-app/server/hash_password";

await hash_password_command("X_CHAT_PASSWORD_HASH_FILE");
