# Testing

Use a development database only. Install dependencies, run the migrations, seed and build first.

| Command | Covers |
|---|---|
| `pnpm test` | Roles, validation, tokens, chatbot rules, encryption, webhook signatures, no pretend payments in production |
| `pnpm test:integration` | The real API and database: accounts, client separation, WhatsApp, limits, billing, admin, chatbot engine |
| `pnpm test:worker` | The real worker delivers an email through SMTP |
| `pnpm test:e2e` | The website in a browser. The API must be running and the database seeded |
| `pnpm typecheck`, `pnpm lint` | Code checks |

`pnpm test:integration` starts its own API processes on ports 4100 and up, each with a temporary database that it removes afterwards. Your development data is not touched. Add a name to run part of it: `pnpm test:integration billing`.

Meta and Razorpay are replaced by local servers through `META_GRAPH_BASE_URL` and `RAZORPAY_BASE_URL`. No test reaches the internet or a real phone.

To use an installed browser for the browser tests, set `CHROMIUM_PATH`.

GitHub Actions runs all of this on every push (`.github/workflows/ci.yml`).

## Not covered

Real Meta and Razorpay accounts, a public server with a real domain, load, and a professional security review.
