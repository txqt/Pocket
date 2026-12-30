# Architecture and compatibility

## Request path

1. The Windows launcher starts `src/server.cjs`. It binds a desktop HTTP listener to loopback and a separate HTTPS listener to the selected private IPv4 address, both on TCP port 3791.
2. The desktop panel creates a QR code locally. Its URL fragment carries the PIN. The mobile page removes the fragment from the address bar and exchanges the PIN for a secure, HTTP-only cookie.
3. `src/app.cjs` validates the host, origin, subnet and pairing session. It serves three public assets from an explicit list and keeps the selected conversation and pending turn in memory.
4. `src/history.cjs` opens both Codex databases read-only. It projects user text, assistant replies and progress messages. The browser polls for changes and sends the last displayed revision and selection token.
5. `src/codex.cjs` starts a local app-server process over standard input and output. A new chat uses `thread/start`. A continuation uses `thread/resume` with a validated thread ID. The helper then sends `turn/start` and closes after completion. Cancellation requests use `turn/interrupt`.

The selection token rejects messages submitted from a stale Pocket view. Only one Pocket turn runs at a time. The server checks whether Codex is already processing the target thread before sending. Independent desktop clients can still race with Pocket.

## Paths and configuration

All settings below are optional environment variables. Set them in the PowerShell window used to launch Pocket.

| Variable | Default | Purpose |
| --- | --- | --- |
| `POCKET_INTERFACE` | `Wi-Fi` | Windows name of the private network adapter |
| `POCKET_CODEX` | `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe` | Absolute path to the trusted Codex executable |
| `POCKET_OPENSSL` | `%ProgramFiles%\Git\usr\bin\openssl.exe` | Absolute path to OpenSSL |
| `CODEX_HOME` | `%USERPROFILE%\.codex` | Local Codex configuration and databases |

New chats use `%LOCALAPPDATA%\Pocket\Chats` as their working directory. Existing threads keep their original project. The temporary TLS key is read into memory and its file is removed during startup. Session cookies expire after 12 hours. The app limits each turn to four minutes and each prompt to 8,000 characters.

## Compatibility boundary

This release expects `state_5.sqlite` with the `threads` table and `thread_history_1.sqlite` with `thread_turns` and `thread_items`. The local app-server protocol and these schemas may change independently of Pocket. If a newer Codex installation changes either schema, update the reader and synthetic fixtures together. Do not rename or edit a live Codex database to force compatibility.

The Wi-Fi listener serves Pocket only. The Codex app server communicates through child-process pipes and has no network listener created by Pocket.
