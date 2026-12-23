# Security

Implemented: Argon2id (64 MiB, 3 iterations, parallelism 1); hashed opaque tokens; HTTP-only access/refresh cookies; SameSite=Lax; mandatory HTTPS/secure-cookie validation in production; CSRF token validation and exact Origin allowlist; strict Zod bodies; Redis rate limits; tenant membership/role checks on every request; suspension; token expiry/one-use transactions; SMTP outbox; safe public identity projections; tenant audit events; Helmet/API and frontend security headers; non-root container runtime.

Email actions use URL fragments, which are removed from browser history when the page opens, and require explicit confirmation. Verification tokens last 24 hours, reset tokens one hour, invitations seven days. Password reset revokes every user session. Access tokens last 15 minutes and sessions 30 days. Refresh replay detection currently covers the preceding token, not arbitrary older generations. Session rotation has a compare-and-swap guard against concurrent reuse. Multi-tab refresh races may require signing in again.

Rate limits are 30 auth actions, 1,200 other requests and 3,000 webhook deliveries per IP per minute. `TRUST_PROXY` is the exact number of proxies in front of the API. In production Caddy sends `/api` straight to the API, so each visitor is counted separately. Limiter failure denies requests. Body parsing uses Nest/Express's default size limit. JSON content validation is server-side.

Current limitations: no MFA, end-user account/data deletion/export yet, no automated retention job, no database row-level security, no platform-admin management screen, no full audit for every login event, no file uploads. Frontend CSP allows inline scripts/styles required by the current Next setup; nonce-based CSP hardening is pending. This release is a development foundation, not a production security certification.

Customer message content is stored in PostgreSQL. Redis notifications contain only tenant/conversation IDs, and logs omit bodies. WhatsApp and Razorpay credentials are stored encrypted (see below). Do not expose Mailpit or development database/Redis ports publicly. Production secrets belong in the deployment secret store. Never seed production. Expired/failed email outbox records need retention and redaction before a public launch.

Indian data-protection obligations require an appropriate notice, lawful processing basis, purpose limitation, retention, security, grievance handling and data-subject request process suited to the business. Meta additionally imposes consent, opt-out, template and messaging-window obligations. This software does not confer automatic legal or Meta compliance; seek qualified review before processing real customer data.


Messaging additions: composite tenant FKs, viewer write restrictions, consent history, STOP/UNSUBSCRIBE suppression, service-window checks at enqueue and delivery, idempotency keys, locked status transitions, and WebSocket authorization per emitted notification. WebSocket handshakes are rate limited to 30/IP/minute. Deleted contacts remain suppressed and hidden. A message is claimed in the database first and sent outside any transaction, so a crash or second worker cannot send it twice.

Bot additions: strict versioned graph validation, no arbitrary code execution, safe variable-name restrictions, 100-node/100-step limits, transactionally pinned versions and persisted waits, role checks on editor writes, and tenant-scoped execution/lead reads. Captured answers are customer data stored in PostgreSQL; retention/export/deletion controls remain incomplete. Published text is rendered as escaped React text in the UI. HTTP/AI/media nodes are absent until their security controls are implemented.

Platform administration uses a dedicated server guard in addition to global authentication. The flag is read from the database for every request; register/profile DTOs cannot set it. Tenant suspension revokes tenant sessions, and administrator workspaces cannot be suspended through the admin UI. Global plan/config changes use revision checks and append platform audits. Public branding has a strict allowlist of strings/hex colour; it cannot store or return integration credentials. The first production admin is created by `install.sh` on the server.

## Saved keys, webhooks and payments

- WhatsApp tokens, app secrets and Razorpay secrets are encrypted with AES-256-GCM using `ENCRYPTION_KEY`. Each value is bound to its own record, so it cannot be copied to another client. The API never returns them. The Razorpay webhook secret and Meta verify token are shown to super admins because they must be pasted elsewhere.
- Production refuses to start with the sample key from `.env.example`, without `COOKIE_SECURE=true`, or with an address that is not https.
- Webhooks are accepted only with a valid HMAC signature over the exact bytes received. They are exempt from the Origin check and from cookies.
- A returning browser never proves payment. Amount and currency are compared with the saved checkout. Each provider payment is recorded once.
- Pretend payments and the API reference at `/api/docs` are off in production.
- PostgreSQL and Redis have no public port in `docker-compose.prod.yml`. `.env.production` and backups are readable only by the administrator.

Run `openssl rand -hex 32` for a new `ENCRYPTION_KEY` only on a new installation. Changing it makes saved keys unreadable, and they must be entered again.
