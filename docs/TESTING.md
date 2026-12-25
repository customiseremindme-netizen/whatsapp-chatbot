# Testing

Use a development database only. Install dependencies, run the migrations, seed and build first.

| Command | Covers |
|---|---|
| `pnpm test` | Roles, validation, tokens, two-step codes, chatbot rules, the drawing in the editor, encryption, webhook signatures, no pretend payments in production |
| `pnpm test:integration` | The real API and database: accounts, two-step sign-in, protection against guessing, client separation, WhatsApp, limits, billing, admin, chatbot engine. It also holds the same conversations with the engine and the draft test and compares every word |
| `pnpm test:worker` | The real worker delivers an email through SMTP |
| `pnpm test:e2e` | The website in a browser. The API must be running and the database seeded. It clears the request counters in Redis first |
| `pnpm typecheck`, `pnpm lint` | Code checks |

`pnpm test:integration` starts its own API processes on ports 4100 and up, each with a temporary database that it removes afterwards. Your development data is not touched. Add a name to run part of it: `pnpm test:integration billing`.

Meta and Razorpay are replaced by local servers through `META_GRAPH_BASE_URL` and `RAZORPAY_BASE_URL`. No test reaches the internet or a real phone.

To use an installed browser for the browser tests, set `CHROMIUM_PATH`.

GitHub Actions runs all of this on every push (`.github/workflows/ci.yml`). Two more run when their files change: one installs the website on a clean server (`server.yml`), one starts the free trial as a codespace does (`trial.yml`).

## Not covered

Real Meta and Razorpay accounts, a public server with a real domain, load, and a professional security review.
