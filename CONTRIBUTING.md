# Contributing to Pocket

Install Node.js 24 and run `npm ci --ignore-scripts`. Run `npm run check` before submitting a change. Use `npm run format` to format source files and tests.

| Location | Responsibility |
| --- | --- |
| `src/server.cjs` | Network binding, TLS certificate and startup |
| `src/app.cjs` | HTTP routes, pairing, session and chat selection |
| `src/history.cjs` | Read-only SQLite queries and message filtering |
| `src/codex.cjs` | Codex app-server protocol and turn lifecycle |
| `public/` | Vietnamese browser UI, JavaScript and CSS |
| `test/` | Node test runner and synthetic database fixtures |
| `docs/` | Architecture, local settings and compatibility |
| `.github/workflows/` | Windows CI checks |

Keep pull requests focused. Describe the behavior changed, how you verified it and any compatibility impact. For a change to pairing or history, add a regression test that covers a denied request as well as the successful path.

Use fake data in tests and screenshots. Never commit live databases, provider settings, secrets, pairing codes or chat logs. For a manual smoke test, use a disposable conversation and revoke the test session when finished.
