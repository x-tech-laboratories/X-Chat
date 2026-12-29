# X-Chat

[![Latest release](https://img.shields.io/github/v/release/x-tech-laboratories/X-Chat?style=for-the-badge&logo=github&label=Release)](https://github.com/x-tech-laboratories/X-Chat/releases/latest)
[![Download AppImage](https://img.shields.io/badge/Linux-AppImage-blue?style=for-the-badge&logo=appimage&logoColor=white)](https://github.com/x-tech-laboratories/X-Chat/releases/latest/download/x-chat-x86_64.AppImage)
[![Download Flatpak](https://img.shields.io/badge/Linux-Flatpak-4A90D9?style=for-the-badge&logo=flatpak&logoColor=white)](https://github.com/x-tech-laboratories/X-Chat/releases/latest/download/x-chat-x86_64.flatpak)
[![Download Android APK](https://img.shields.io/badge/Android-APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/x-tech-laboratories/X-Chat/releases/latest/download/x-chat.apk)
[![Nix Flake](https://img.shields.io/badge/Nix-Flake-5277C3?style=for-the-badge&logo=nixos&logoColor=white)](nix/flake.nix)

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/x-tech-laboratories/X-Chat"><img alt="Get it on Obtainium" src="https://x-tech-laboratories.github.io/obtainium.png" height="48"></a>

X-Chat is a Matrix client that sorts every chat by platform, then server or space, then channel, with the mautrix bridges joining Discord, WhatsApp, Telegram and the rest into one homeserver. It runs in a browser against its own server, as a desktop app, and on Android, on the
[X-App](https://github.com/x-tech-laboratories/X-App) base app.

See [docs/design.md](docs/design.md) and [docs/decisions.md](docs/decisions.md).

## Development

```
nix-shell nix/shell.nix   # or nix develop ./nix
npm install
npm run hash-password -- dev-data/password.hash   # the owner's password, asked for
npm run dev:server        # the server, against config.example.json
npm run dev:web           # the page, in a browser
npm run dev               # the desktop app
npm test
```

## Signing in

An install has one owner and no other users. The browser signs in with the owner's password alone, from the file
`X_CHAT_PASSWORD_HASH_FILE` names, written by `npm run hash-password -- <file>`, which asks for the password rather than
taking it on the command line; an older accounts file with several lines signs in with the first. On the **Your
account** page the owner turns on a second factor and ends sessions and device tokens. Signing in to Matrix is
separate: the daemon keeps that session.

## Sync

Messages and the chat layout already travel through Matrix. X-Chat's own sync carries only its settings, between the
server and each desktop app, over [js-libp2p](https://libp2p.io) through X-App. Link two of them once: press **Link a
device** under **Settings → Sync** on either one, pick the other from the devices found on the network (or type its
address), and check that both show the same code before accepting on both.

A computer or server syncs on port **23926**, on TCP and UDP (WebRTC-Direct), which a firewall must let in; it was
3926 before. `X_CHAT_PEER_PORT`, `sync_port` in the server's config or Settings move it. Old and new versions do not
sync with each other, so update every device together.

The phone keeps no copy of its own: it is a window onto a daemon, since Android cannot keep a Matrix client running.

## The desktop app and its daemon

The desktop app's window talks to a daemon, which is the Matrix client. **Daemon settings**, folded at the end of
Settings, choose which daemon the window works on: this computer's, or another at its https address, signed in once
with its owner's password. They also say whether web pages on other devices may reach this computer's daemon, always
over https. None of it changes sync between devices.

## NixOS

```nix
inputs.x-chat.url = "github:x-tech-laboratories/X-Chat?dir=nix";

imports = [ x-chat.nixosModules.default ];
services.x-chat = {
  enable = true;
  adminsFile = "/var/lib/secrets/x-chat-owner";   # the owner's password hash
  openFirewall = true;   # the web UI's port, and syncPort (23926) on TCP and UDP
};
```

`syncPort` moves the sync port.

## License

GPL-3.0-or-later.
