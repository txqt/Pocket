# Pocket

Continue a local Codex conversation from your phone while your Windows PC stays at your desk. Pocket serves a small web app on your Wi-Fi network and uses the Codex installation already signed in on your PC. The phone only needs a browser.

[![Checks](https://github.com/txqt/Pocket/actions/workflows/checks.yml/badge.svg)](https://github.com/txqt/Pocket/actions/workflows/checks.yml)

**Windows · Node.js 24 · Vietnamese interface · One paired browser**

## What you can do

- Search local conversations by title or project folder. Active chats appear first.
- Read messages and progress updates, including archived conversations.
- Resume an idle conversation in its original thread or create a new one from the phone.
- Follow the same conversation in the desktop and mobile Pocket views. Drafts stay in the browser tab.
- Revoke the phone session from the PC or stop the server when you are done.

Pocket is an independent project. It uses the local Codex app server and the model provider configured on your PC. Normal provider charges may apply.

## Requirements

| Component | Expected setup |
| --- | --- |
| Computer | Windows with a private IPv4 address on a trusted Wi-Fi network |
| Runtime | Node.js 24 with npm, plus Git for Windows with OpenSSL |
| Codex | An authenticated local installation with the app server and paginated SQLite history |
| Phone | A modern browser on the same subnet as the PC |

Tested with Node.js 24.22.1 and Codex CLI 0.180.0 in API key mode. The history reader depends on the local Codex database schema. Check [compatibility and configuration](docs/architecture.md) if your installation differs.

## Quick start

Run these commands in PowerShell on the PC.

```powershell
git clone https://github.com/txqt/Pocket.git
cd Pocket
npm ci --ignore-scripts
npm start
```

1. Open [Pocket on this PC](http://127.0.0.1:3791/). On a narrow window, select **Thiết bị** to display the pairing panel.
2. Scan the QR code with your phone. Alternatively, open the HTTPS address shown on the PC and enter the ten-digit code.
3. Pocket creates a self-signed certificate at startup. Check the address and compare the certificate’s SHA-256 fingerprint with **Kiểm tra chứng chỉ HTTPS** on the PC before trusting the connection. If you cannot verify it, stop pairing.
4. Tap **Chọn chat** to find a conversation, or **Chat mới** to start one.

After the first install, double-click **Mo Pocket.cmd** to start Pocket and open the desktop panel. Keep the PC awake. Use **Ngắt kết nối điện thoại** to revoke the paired browser or **Tắt máy chủ Pocket** to stop the server.

## How sync works

Pocket reads saved messages from Codex and asks the local app server to start or resume a thread. It never writes SQL into the Codex databases. The phone and desktop Pocket pages share one selection. The native Codex window keeps its own selection and may need to reopen a thread to display new turns.

Pocket shows text from local user conversations. It excludes account-bound records, attached child threads, tool output and internal reasoning. A phone can follow a running turn and send a message once it ends. Restore archived chats in Codex before replying. Avoid sending from two clients at exactly the same time.

## Privacy

Use Pocket only on a trusted PC and network. Anyone with access to the local desktop panel can read the visible conversations and pair a phone. A paired browser can read those chats and send prompts through your account for up to 12 hours. Restarting the server invalidates the pairing.

Do not expose the port to the Internet or share pairing screenshots. Read [SECURITY.md](SECURITY.md) before use.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Pocket cannot find Wi-Fi | Run `Get-NetAdapter` and set `$env:POCKET_INTERFACE` to the connected adapter name before starting. |
| The phone cannot connect | Check the current QR address, guest network isolation, VPN routing and Windows Firewall. Use the same trusted subnet. |
| The page asks for a new code | Open the desktop panel. Revoke a previous browser session if needed and scan the new QR code. |
| Local history fails to open | Open Codex first and verify the database names and schema described in the architecture guide. |
| Codex still holds a chat open | Even an idle client can hold the writer lock. Close the owning session before retrying, or choose a different chat. Pocket does not force a takeover or queue the message. |
| The send button is disabled | Wait for the current turn to finish or restore the archived conversation in Codex. |

## Development

```powershell
npm test
npm run check
npm run format
```

The tests use synthetic messages and temporary databases. They require neither personal Codex history nor an API key. See [CONTRIBUTING.md](CONTRIBUTING.md) for the repository layout and review checklist.
