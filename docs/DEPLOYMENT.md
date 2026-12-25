# Deployment

## One server (recommended)

`sudo bash install.sh` on Ubuntu installs Docker if needed, asks for the web address, email account and admin login, then builds and starts `docker-compose.prod.yml`. Start with 2 processors and 4 GB memory, and about 20 GB of free disk. Ports 80 and 443 must be open. Point the domain's A record to the server first, so the HTTPS certificate can be issued.

| Service | Role |
|---|---|
| caddy | The only public service. HTTPS certificate, `/api` and `/socket.io` to the API, the rest to the website |
| web | Next.js website |
| api | REST API, webhooks and live updates |
| worker | Sends messages and emails, runs timers and billing |
| migrate | Updates the database before each start, then stops |
| postgres, redis | Data. In a network of their own without internet access |

All services restart by themselves. Logs are limited to 30 MB each. The website, the API and the worker run as an ordinary user with read-only files, and the website gets no passwords or keys. See [security](SECURITY.md#the-server).

Answers can be given as variables for an install without questions: `DOMAIN`, `SMTP_USER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_PASSWORD`, `SENDER_NAME`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

### A new server that prepares itself

`infrastructure/server/first-start.sh` does the installation without anyone at the terminal, for example when an assistant sets up the server through the hosting company's API.

1. Fill in `DOMAIN` and save the script as the post-install script. Create the server with Ubuntu 24.04. The script writes to the log of the hosting company, at Hostinger `/post_install.log`.
2. Add the A record as soon as the server has its IP address. The certificate is requested again by itself until the record works.
3. The owner opens the server's terminal and types `bash finish.sh`. With a private repository it first shows the server's own key, which the owner adds under **Settings → Deploy keys** without write access, and goes on by itself once GitHub accepts it. Then it asks for the email account and the owner's login, so nobody else sees them.
4. Allow only ports 22, 80 and 443 in the firewall.

With a public repository the script also builds and starts the website before anyone logs in. The key stays on the server, and `update.sh` uses it later.

### Settings

`.env.production` is created by the installer with a random database password and `ENCRYPTION_KEY`, readable only by the administrator. **Without `ENCRYPTION_KEY` the saved WhatsApp and Razorpay keys cannot be read.** Run `install.sh` again after changing the file. Changing `DOMAIN` rebuilds the website; then press **Check again** on each number and update the webhook in Razorpay.

### Commands

```sh
sudo bash install.sh email                                  # email account
sudo bash install.sh password                               # super admin password
sudo bash infrastructure/server/backup.sh
sudo bash infrastructure/server/restore.sh backups/FILE.dump
sudo bash infrastructure/server/update.sh                   # backup, newest version and security updates
docker compose -f docker-compose.prod.yml --env-file .env.production logs --tail 100 worker
```

`update.sh` also gets the newest releases of Caddy, PostgreSQL 17, Redis 7 and the Linux system that the programs are built on. The version before is removed after a successful start, so the disk does not fill up.

`install.sh password` also turns off two-step sign-in for that super admin.

Backups run nightly from `/etc/cron.d/portalflow-backup` and the newest 14 are kept in `backups/`. Copy them off the server. A `.settings` file next to each dump holds the matching keys.

## Another way

Build `infrastructure/docker/Dockerfile` with `--build-arg NEXT_PUBLIC_API_ORIGIN=https://your-domain`, and set the variables in `.env.production.example`. Run the database migration before the API. `TRUST_PROXY` is the number of proxies in front of the API: too high lets visitors fake their address, too low groups all visitors into one rate limit. Behind an outbound proxy, pass its certificate with `--secret id=proxy_ca,src=FILE`.

`docker-compose.app.yml` is for local development only.

## Monitoring

`GET /api/v1/health` checks the database. The super admin **Overview** warns about late messages or emails, failed emails, numbers that need attention and payments to review. There is no external alerting.

## What was tested

The full stack was built and run with Docker on one machine with a local certificate: install, admin login, a purchase and a chatbot conversation against stand-ins for Razorpay and Meta, backup, restore, update and a second install. It was also checked that a program cannot change its files, and that the website cannot reach the database. GitHub repeats the installation, a sign-in, a backup and a restore on a clean Ubuntu 24.04 when these files change (`.github/workflows/server.yml`). It has not run on a public server with a real domain.
