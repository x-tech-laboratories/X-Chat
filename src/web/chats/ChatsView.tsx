// The Chats page: a sign-in form until the daemon has a Matrix account, then the chat picked in the sidebar's tree.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useState } from "react";
import { PageHeading } from "@x-tech-laboratories/x-app/web/react/layout";
import { attempt } from "@x-tech-laboratories/x-app/web/react/toasts";

import { ChatRoom } from "./ChatRoom.tsx";
import { matrix, refresh, use_chat_state } from "./store.ts";

// ── Sign in ──────────────────────────────────────────────────────────────────

function MatrixSignIn({ error }: { error: string | null }) {
  const [homeserver, set_homeserver] = useState("");
  const [user, set_user] = useState("");
  const [password, set_password] = useState("");
  const [busy, set_busy] = useState(false);

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        set_busy(true);
        attempt(
          matrix()
            .sign_in_matrix(homeserver, user, password)
            .then(() => set_password(""))
            .then(refresh)
            .finally(() => set_busy(false)),
        );
      }}
    >
      <p>Sign in to the Matrix account your bridges use. X-Chat keeps only the session, never the password.</p>
      {error && <p className="error">{error}</p>}
      <label>
        Homeserver
        <input value={homeserver} placeholder="https://matrix.example.org" onChange={(event) => set_homeserver(event.currentTarget.value)} required />
      </label>
      <label>
        User
        <input value={user} placeholder="@me:example.org" autoComplete="username" onChange={(event) => set_user(event.currentTarget.value)} required />
      </label>
      <label>
        Password
        <input type="password" value={password} autoComplete="current-password" onChange={(event) => set_password(event.currentTarget.value)} required />
      </label>
      <button type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export function ChatsView({ room_id }: { room_id: string | null }) {
  const { status, tree } = use_chat_state();

  if (!status) return <PageHeading title="Chats" />;
  if (status.state === "signed_out" || (status.state === "failed" && !status.user_id))
    return (
      <>
        <PageHeading title="Sign in to Matrix" />
        <MatrixSignIn error={status.error} />
      </>
    );

  const room = room_id ? tree.find((node) => node.room_id === room_id && node.kind === "room") : null;
  return (
    <>
      <PageHeading title={room?.name ?? "Chats"} />
      {status.state === "connecting" && <p>Connecting to {status.homeserver}…</p>}
      {status.state === "failed" && <p className="error">{status.error}</p>}
      {room ? <ChatRoom room_id={room.room_id!} /> : <p>Pick a chat in the sidebar.</p>}
      <button type="button" onClick={() => attempt(matrix().sign_out_matrix())}>
        Sign out of {status.user_id}
      </button>
    </>
  );
}
