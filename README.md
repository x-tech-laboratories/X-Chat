# X-Chat

X-Chat is a Matrix client that sorts every chat by platform, then server or space, then channel, with the mautrix bridges joining Discord, WhatsApp, Telegram and the rest into one homeserver. It runs in a browser against its own server, as a desktop app, and on Android, all syncing
through the server, on the [X-App](https://github.com/x-tech-laboratories/X-App) base app.

See [docs/design.md](docs/design.md) and [docs/decisions.md](docs/decisions.md).

## Development

```
nix-shell nix/shell.nix   # or nix develop ./nix
npm install
npm run dev:server        # the server, against config.example.json
npm run dev:web           # the page, in a browser
npm run dev               # the desktop app
npm test
```

## License

GPL-3.0-or-later.
