#!/bin/bash
# Installs everything on a new Ubuntu 24.04 server without anyone at its terminal.
# Fill in DOMAIN and give this file to the hosting company as the "post-install script".
# It runs once as the administrator and holds no passwords. Afterwards the owner finishes in
# the server's terminal, which asks for the email account and a login:
#   cd /opt/whatsapp-chatbot && sudo bash install.sh email
DOMAIN=${DOMAIN:-} # for example app.yourbusiness.com
CODE=/opt/whatsapp-chatbot
export HOME=/root DEBIAN_FRONTEND=noninteractive
[ -n "$DOMAIN" ] || { echo "Fill in DOMAIN first."; exit 1; }
# A new server may still be busy updating itself.
for _ in $(seq 1 60); do
  apt-get update -q && apt-get install -yq git curl openssl && break
  sleep 10
done
[ -d $CODE ] || git clone https://github.com/customiseremindme-netizen/whatsapp-chatbot.git $CODE || exit 1
cd $CODE || exit 1
# Until the new version is merged, it is on its own branch.
[ -f install.sh ] || git checkout claude/wizardly-franklin-hs1usc || exit 1
# Nobody answers here, so this starts the website and then stops at the owner's password.
DOMAIN=$DOMAIN bash install.sh < /dev/null
docker compose -f docker-compose.prod.yml --env-file .env.production ps
if curl -skf -o /dev/null -m 20 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/v1/health"; then
  echo "PREPARED: https://$DOMAIN is running. Now run: cd $CODE && sudo bash install.sh email"
else
  echo "STARTED: https://$DOMAIN does not answer yet. Check that its A record points to this server."
fi
