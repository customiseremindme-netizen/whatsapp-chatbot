#!/usr/bin/env bash
# Puts the whole website online on one Linux server.
#   sudo bash install.sh            install, or start again after a change
#   sudo bash install.sh email      add or change the email account
#   sudo bash install.sh password   set a new super admin password
# Safe to run again: it keeps your saved settings, passwords and data.
# Any question can be answered in advance with a variable, for example DOMAIN=app.example.com
set -euo pipefail
cd "$(dirname "$0")"
SETTINGS=.env.production
TASK=${1:-}
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\n\033[31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }
ask() { # ask VARIABLE "Question" "default"
  local name=$1 question=$2 default=${3:-} answer
  [ -n "${!name:-}" ] && return
  [ -t 0 ] || { printf -v "$name" '%s' "$default"; return; }
  read -r -p "$question${default:+ [$default]}: " answer
  printf -v "$name" '%s' "${answer:-$default}"
}
ask_secret() { # never shown on the screen
  local name=$1 question=$2 answer
  [ -n "${!name:-}" ] && return
  [ -t 0 ] || return 0
  read -r -s -p "$question: " answer; echo
  printf -v "$name" '%s' "$answer"
}
ask_admin() { # ask_admin [new]: the super admin's email address and password, and the name of a new one
  if [ "${1:-}" = new ]; then ask ADMIN_NAME "Your name"; fi
  while :; do
    ask ADMIN_EMAIL "Your email address"
    [[ "$ADMIN_EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || [ ! -t 0 ] && break
    echo "That is not an email address."; ADMIN_EMAIL=
  done
  ADMIN_PASSWORD=${ADMIN_PASSWORD:-}
  while [ "${#ADMIN_PASSWORD}" -lt 12 ]; do
    [ -t 0 ] || stop "the website is running, but the super admin password is missing (12 or more characters). Run this in the server's terminal and answer the questions: sudo bash install.sh ${TASK:-email}"
    [ -z "$ADMIN_PASSWORD" ] || echo "That password is too short."
    ADMIN_PASSWORD=
    ask_secret ADMIN_PASSWORD "Choose a password, 12 or more characters (not shown while typing)"
  done
}
web_ports() { # the programs that answer on the web ports of this server
  ss -Hltnp 'sport = :80 or sport = :443' 2>/dev/null | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | sort -u | paste -sd' ' - || true
}
saved() { sed -n "s/^$1='\{0,1\}\([^']*\)'\{0,1\}$/\1/p" "$SETTINGS" | head -1; }
[ "$(id -u)" = 0 ] || stop "run it as the administrator: sudo bash install.sh"
command -v openssl >/dev/null || stop "openssl is missing. Install it with: apt-get install -y openssl"

if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  say "Installing Docker (the program that runs the website)"
  curl -fsSL https://get.docker.com | sh
fi
docker info >/dev/null 2>&1 || stop "Docker is installed but not running. Try: systemctl start docker"
# Only one program can answer visitors. Say so before asking anything, unless it is this website itself.
if [ -z "$(docker ps -q --filter label=com.docker.compose.project=portalflow --filter label=com.docker.compose.service=caddy)" ]; then
  others=$(web_ports)
  [ -z "$others" ] || stop "another program already uses the web ports 80 and 443 of this server: $others. This website needs them for itself. Use a server of its own, or remove that program and run this again"
fi
first=$([ -f "$SETTINGS" ] && echo no || echo yes)

if [ ! -f "$SETTINGS" ]; then
  say "A few questions. Press Enter to accept the value in [brackets]."
  ask DOMAIN "Website address, without https:// (example: app.yourbusiness.com)"
  DOMAIN=$(printf '%s' "$DOMAIN" | tr 'A-Z' 'a-z' | sed 's#^https\{0,1\}://##; s#/.*$##; s/[[:space:]]//g')
  [[ "$DOMAIN" = localhost || "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || stop "'$DOMAIN' is not a website address"
  if [ "$DOMAIN" != localhost ]; then
    address=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
    if [ -z "$address" ]; then
      echo "Warning: $DOMAIN does not point anywhere yet. Add a DNS 'A' record to this server: $(hostname -I | awk '{print $1}')"
    elif ! hostname -I | tr ' ' '\n' | grep -qxF "$address"; then
      echo "Warning: $DOMAIN points to $address, which does not look like this server ($(hostname -I | awk '{print $1}'))."
    fi
  fi
  umask 077
  cat > "$SETTINGS.new" <<EOF
# Created by install.sh. Keep this file private and keep a copy somewhere safe.
# Without ENCRYPTION_KEY the saved WhatsApp and Razorpay keys cannot be read.
DOMAIN='$DOMAIN'
POSTGRES_PASSWORD='$(openssl rand -hex 24)'
ENCRYPTION_KEY='$(openssl rand -hex 32)'
EMAIL_DELIVERY_ENABLED='unanswered'
EOF
  mv "$SETTINGS.new" "$SETTINGS"
fi
chmod 600 "$SETTINGS"
DOMAIN=$(saved DOMAIN)
[ -n "$DOMAIN" ] || stop "$SETTINGS has no DOMAIN line"
if [ "$TASK" = email ] || [ "$(saved EMAIL_DELIVERY_ENABLED)" = unanswered ]; then
  echo
  echo "Email account that sends sign-up, password and payment emails."
  echo "For a Hostinger mailbox keep the suggested server. Leave the address empty to skip for now."
  ask SMTP_USER "Email address that sends the emails"
  if [ -n "${SMTP_USER:-}" ]; then
    ask SMTP_HOST "Mail server" smtp.hostinger.com
    ask SMTP_PORT "Mail server port" 465
    ask_secret SMTP_PASSWORD "Password of that email account (not shown while typing)"
    ask SENDER_NAME "Name shown on the emails" "WhatsApp Chatbot"
  fi
  case "${SMTP_USER:-}${SMTP_HOST:-}${SMTP_PORT:-}${SMTP_PASSWORD:-}${SENDER_NAME:-}" in
    *\'*|*$'\n'*) stop "a value contains the ' character, which cannot be saved. Change it and run this again" ;;
  esac
  (
    umask 077
    { grep -v '^EMAIL_DELIVERY_ENABLED=\|^SMTP_' "$SETTINGS"; cat <<EOF; } > "$SETTINGS.new"
EMAIL_DELIVERY_ENABLED='$([ -n "${SMTP_USER:-}" ] && echo true || echo false)'
SMTP_HOST='${SMTP_HOST:-}'
SMTP_PORT='${SMTP_PORT:-465}'
SMTP_SECURE='$([ "${SMTP_PORT:-465}" = 465 ] && echo true || echo false)'
SMTP_USER='${SMTP_USER:-}'
SMTP_PASSWORD='${SMTP_PASSWORD:-}'
SMTP_FROM='${SENDER_NAME:-WhatsApp Chatbot} <${SMTP_USER:-hello@$DOMAIN}>'
EOF
  )
  mv "$SETTINGS.new" "$SETTINGS"
fi
compose() { docker compose -f docker-compose.prod.yml --env-file "$SETTINGS" "$@"; }

if [ "$first" = yes ] && [ -t 0 ]; then # all questions first, so nobody has to wait for the next one
  say "Your own login as the super admin"
  ask_admin new
fi

say "Building the website. The first time takes several minutes."
compose build ${BUILD_OPTIONS:-}
say "Starting"
start() { compose up -d --wait --wait-timeout 300; }
start || {
  others=$(web_ports)
  echo "Not everything started. On the web ports now: ${others:-nothing}. Trying once more."
  sleep 10
  start
} || {
  compose ps; compose logs --tail 40
  stop "the website did not start. Send the lines above to your developer"
}
# Each update leaves the previous version behind, about 3 GB. Other programs are not touched.
docker image prune --force --filter label=app=portalflow > /dev/null || true

admins=$(compose exec -T postgres psql -U portalflow -d portalflow -tAc 'select count(*) from "User" where "platformAdmin"')
if [ "$admins" = 0 ] || [ "$TASK" = password ]; then
  if [ "$admins" = 0 ]; then
    say "Creating your own super admin account"
    ask_admin new
  else
    say "Set a new super admin password"
    ask_admin
  fi
  export ADMIN_NAME=${ADMIN_NAME:-} ADMIN_EMAIL ADMIN_PASSWORD
  compose run --rm --no-deps -T -e ADMIN_NAME -e ADMIN_EMAIL -e ADMIN_PASSWORD api pnpm --silent --filter @portalflow/database create-admin
fi
if [ "$(saved EMAIL_DELIVERY_ENABLED)" = true ]; then
  compose run --rm --no-deps -T worker node apps/worker/dist/check-email.js || true
else
  echo "Emails are off. Clients cannot get sign-up or password emails until you run: sudo bash install.sh email"
fi
if [ -d /etc/cron.d ]; then
  echo "17 21 * * * root cd '$PWD' && bash infrastructure/server/backup.sh >> /var/log/portalflow-backup.log 2>&1" > /etc/cron.d/portalflow-backup
  chmod 644 /etc/cron.d/portalflow-backup
  echo "A backup is saved every night in $PWD/backups"
fi
say "Your website is running: https://$DOMAIN"
echo "Sign in, then open Super admin. The checklist there shows what to do next."
