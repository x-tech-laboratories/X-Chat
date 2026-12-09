# X-Chat as X-App's Nix lib builds it; the flake and shell.nix both read it.
{
  name = "x-chat";
  display_name = "X-Chat";
  env_prefix = "X_CHAT";
  src = ../.;
  description = "X-Chat: a Matrix client that sorts chats by platform, server or space, and chat";
  module_description = "a Matrix client served as a web app";
  desktop_comment = "Chats from every bridged platform, sorted";
  port = 3925;
  database_file = "chat.db";
  sync_example = "https://chat.example.org/api/";
  desktop = true;
}
