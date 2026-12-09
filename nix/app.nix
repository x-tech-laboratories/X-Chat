# X-Chat as X-App's Nix lib builds it; the flake and shell.nix both read it.
{
  name = "x-chat";
  display_name = "X-Chat";
  env_prefix = "X_CHAT";
  src = ../.;
  description = "X-Chat: what it keeps, synced through your own server";
  module_description = "a web app that its devices sync with";
  desktop_comment = "X-Chat";
  port = 3925;
  database_file = "chat.db";
  sync_example = "https://chat.example.org/api/";
  desktop = true;
}
