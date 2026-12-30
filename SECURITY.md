# Security and privacy

Pocket is designed for one person on a trusted Windows PC and a trusted local network. The desktop panel trusts clients running on the PC. Anyone who can use that panel can read eligible conversations, send messages and issue a pairing code.

- Keep the port off the public Internet. Do not use port forwarding, public tunnels or a shared computer.
- Treat the QR code, PIN and session cookie as private. Check the HTTPS certificate fingerprint on the PC before pairing a phone.
- One browser can pair at a time. Six failed attempts per minute trigger a temporary rate limit. Revoke an unfamiliar device immediately from the desktop panel.
- The phone can read visible chat text and submit prompts with your configured provider. A conversation can itself contain secrets. The app does not redact message text.
- Pocket requests read-only Codex execution, disables several common tools and rejects interactive approval requests. Review your own Codex configuration, custom providers, hooks and MCP servers before use. Read-only execution does not prevent access to sensitive information.
- Model requests follow the normal Codex provider configuration. The application does not need an API key in this repository or in the phone browser.

## Reporting a problem

Use the repository’s private vulnerability reporting option if available. Do not post credentials, screenshots of pairing codes, session data, local database files or real conversation transcripts in an issue. A minimal reproduction with synthetic data is preferred.
