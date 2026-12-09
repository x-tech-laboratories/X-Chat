# Decisions

- **2026-12-08 · Homeserver and bridges.** X-Chat connects to a homeserver the user already runs, with its mautrix bridges
  already set up. It does not deploy Synapse, conduwuit or any bridge; nixpkgs' modules do that.
- **2026-12-08 · First version.** The chat tree, a timeline (text, images, replies) and a composer. Reactions, threads,
  edits, media upload and calls come in later rounds.
- **2026-12-08 · Encryption.** The daemon does end-to-end encryption with matrix-js-sdk's Rust crypto, keeping the keys in
  its own store. Device verification and key backup are driven from the UI.
- **2026-12-08 · Layout lives in Matrix.** The user's renames, order, folders, pins and hidden rooms are kept in Matrix
  account data, so every Matrix session sees the same tree without X-Chat syncing it itself.
- **2026-12-09 · Phone is a portal.** The Matrix client and its keys live in the daemon, so the Android app connects to
  a daemon rather than keeping its own copy.
