#!/bin/bash
# Prepares a new Ubuntu 24.04 server without anyone at its terminal.
# Fill in DOMAIN and give this file to the hosting company as the "post-install script".
# It runs once as the administrator and holds no passwords. Afterwards the owner opens the
# server's terminal and types: bash finish.sh
DOMAIN=${DOMAIN:-} # for example app.yourbusiness.com
PROJECT=customiseremindme-netizen/whatsapp-chatbot
CODE=/opt/whatsapp-chatbot
export HOME=/root DEBIAN_FRONTEND=noninteractive GIT_TERMINAL_PROMPT=0
[ -n "$DOMAIN" ] || { echo "Fill in DOMAIN first."; exit 1; }
# A new server may still be busy updating itself.
for _ in $(seq 1 60); do
  apt-get update -q && apt-get install -yq git curl openssl openssh-client && break
  sleep 10
done
{ command -v docker && docker compose version; } > /dev/null 2>&1 || curl -fsSL https://get.docker.com | sh

# With this key the server can read a private project. It is made here and never leaves the
# server. The second line is GitHub's own key from its documentation, so nobody can pose as GitHub.
mkdir -p -m 700 /root/.ssh
[ -f /root/.ssh/id_ed25519 ] || ssh-keygen -q -t ed25519 -N "" -C "website server" -f /root/.ssh/id_ed25519
grep -qs "^github.com ssh-ed25519" /root/.ssh/known_hosts ||
  echo "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" >> /root/.ssh/known_hosts

{
  printf 'DOMAIN=%q PROJECT=%q CODE=%q\n' "$DOMAIN" "$PROJECT" "$CODE"
  cat << 'EOF'
# The owner runs this once in the server's terminal: bash finish.sh
# It gets the website from GitHub if it is not here yet, and asks for the email account and a login.
set -euo pipefail
[ "$(id -u)" = 0 ] || exec sudo bash "$0"
allowed() { GIT_SSH_COMMAND="ssh -o BatchMode=yes" git ls-remote "git@github.com:$PROJECT.git" HEAD > /dev/null 2>&1; }
if [ ! -d "$CODE" ]; then
  if ! allowed; then
    cat << TEXT

Your project on GitHub is private, so GitHub has to let this server in.
The server can then read your project, but not change it.

1. Open this page:   https://github.com/$PROJECT/settings/keys/new
2. Title:            my server
3. Key:              copy the whole next line into this box

$(cat /root/.ssh/id_ed25519.pub)

4. Leave "Allow write access" empty and press "Add key".

Waiting for GitHub. This goes on by itself.
TEXT
    until allowed; do sleep 5; done
    echo "Thank you. GitHub lets this server in."
  fi
  git clone -q "git@github.com:$PROJECT.git" "$CODE"
fi
cd "$CODE"
export DOMAIN
exec bash install.sh email
EOF
} > /root/finish.sh

if [ ! -d "$CODE" ] && ! git clone -q "https://github.com/$PROJECT.git" "$CODE" 2> /dev/null; then
  echo "PREPARED: the project is private. Now type in this server's terminal: bash finish.sh"
  exit 0
fi
cd "$CODE" || exit 1
# Nobody answers here, so this starts the website and then stops at the owner's password.
DOMAIN=$DOMAIN bash install.sh < /dev/null
docker compose -f docker-compose.prod.yml --env-file .env.production ps
if curl -skf -o /dev/null -m 20 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/v1/health"; then
  echo "PREPARED: https://$DOMAIN is running. Now type in this server's terminal: bash finish.sh"
elif docker ps -q --filter label=com.docker.compose.project=portalflow --filter label=com.docker.compose.service=web | grep -q .; then
  echo "STARTED: https://$DOMAIN does not answer yet. Check that its A record points to this server."
else
  echo "FAILED: the website did not start. The lines above say why. To try again, type in this server's terminal: bash finish.sh"
fi
