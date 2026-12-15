# Design

## What X-Chat is

A Matrix client whose point is organisation. The mautrix bridges interconnect the platforms; X-Chat shows every room as
one tree:

1. **Platform**: Discord, WhatsApp, Telegram, Signal, Matrix, …
2. **Server or space**: a Discord guild, a Matrix space; spaces nest inside spaces.
3. **Chat or channel**, with its unread count. Discord categories may sit between 2 and 3.

## Daemon

The X-App daemon is the Matrix client. It runs matrix-js-sdk against the user's homeserver, keeps one sync loop, caches
rooms and timelines in SQLite and sends changes to every UI as events. UIs never talk to the homeserver directly. The
crypto store lives in the daemon (see decisions).

Messages already sync through Matrix, so X-Chat's own sync only carries its local settings: it declares no tables of
its own, and X-App's sync engine keeps the base settings table alike. Devices link with **Link a device**, comparing the
same code on both, and the sealed sync calls travel over js-libp2p (X-App `peer_node` and `peer_wire`): daemons listen
on TCP and WebRTC-Direct (UDP), both on the sync port **23926** (`ports.peer` in `src/app.ts`), and find each other by
mDNS. `X_CHAT_PEER_PORT`, `sync_port` in the server's config, the NixOS module's `syncPort` or Settings move it.
`POST /api/device/get_sync_status` on the daemon's socket lists the node's addresses, each ending in `/p2p/` and its
peer ID.

An install has one owner, who signs in with a password alone; there are no other users or roles. Other people reach
the owner through Matrix, never through X-Chat's own server.

## Building the tree

Each room is placed by, in order:

- **Platform** from the room's bridge info (`m.bridge`, or the older `uk.half-shot.bridge`) state event: `protocol.id`
  names the platform, with its display name and avatar. A room with no bridge info is Matrix.
- **Server** from the bridge info's `network` (such as a Discord guild), or else from its parent spaces
  (`m.space.child` / `m.space.parent`). A bridge's own per-login space is skipped as a level, since the platform already
  says it.
- **Fallbacks**: a bridged room with no network goes under its platform's **Direct** (one other member) or **Groups**.
- **Overrides** from account data (`com.x-tech.chat.layout`): renames, moves, folders, order, pins and hidden rooms,
  applied last.

The tree is pure code in `src/shared`, so it is tested without a homeserver, and is drawn with X-App's `Tree`.

## Pages and calls

The daemon serves its Matrix calls as the `matrix` host table (`src/shared/matrix/api.ts`): status, sign in and out,
the tree, and the layout. It emits `chat_tree` and `matrix_status` whenever either changes, so pages never poll. The
Matrix session (token, device id) sits in a side database that is never backed up or synced.

Pictures reach the page as data: URLs from `get_media_thumbnail`, which fetches the homeserver's scaled thumbnail with
the session's token. Matrix media needs that token, and a call reaches the daemon over every transport (socket, https,
the phone's portal) where a route of the app's own would not.

A phone is a portal onto a daemon, since Android cannot keep a Matrix client running.

## Later

Pins are not built yet: a pinned room would need a second row for the same room, which the tree's unique ids rule
out, so a folder stands in for them for now.


Platform icons and the space-tree builder may suit other apps; if so they move to X-App.
