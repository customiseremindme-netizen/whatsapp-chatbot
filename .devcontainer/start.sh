#!/usr/bin/env bash
# Starts the free trial of the whole website. GitHub runs this each time the trial is opened.
# It also works on your own computer with Docker: bash .devcontainer/start.sh
# With the word "page" it only opens the start page, which then shows the progress.
# Safe to run again: it keeps what you changed in the trial and fetches a newer version.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p state/page
log=$PWD/state/log.txt
# Two open windows must not start it at the same time.
exec 9> state/lock
flock -n 9 || { echo "Another window is already starting the website. Please wait."; flock 9; }

if [ -n "${CODESPACE_NAME:-}" ]; then
  export TRIAL_HOST="$CODESPACE_NAME-8080.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  export TRIAL_ADDRESS="https://$TRIAL_HOST" TRIAL_HTTPS=true
  if [ "${1:-}" != page ] && [ -z "${TRIAL_NEWEST:-}" ]; then
    GIT_TERMINAL_PROMPT=0 timeout 30 git pull --ff-only --quiet > "$log" 2>&1 9>&- || true
    TRIAL_NEWEST=1 exec bash "$PWD/start.sh"
  fi
else
  export TRIAL_HOST=localhost:8080 TRIAL_ADDRESS=http://localhost:8080 TRIAL_HTTPS=false
fi
[ -s state/key ] || (umask 077; openssl rand -hex 32 > state/key)
TRIAL_KEY=$(cat state/key)
# Only a change in these files needs a new build. The address is part of the build as well.
TRIAL_VERSION="$(git -C .. ls-tree HEAD apps packages infrastructure/docker package.json \
  pnpm-lock.yaml pnpm-workspace.yaml turbo.json .devcontainer/samples.mjs 2> /dev/null | cksum) $TRIAL_ADDRESS"
TRIAL_RULES=$(cksum < Caddyfile) # a changed file restarts the program that reads it
export TRIAL_KEY TRIAL_VERSION TRIAL_RULES
compose() { docker compose -f compose.yml "$@"; }
built() { docker image inspect --format '{{index .Config.Labels "version"}}' portalflow:trial 2> /dev/null || true; }

# The start page reads this file and shows how far it is.
tell() { # tell STEP READY PROBLEM
  printf '{"step":%s,"since":%s,"first":%s,"build":%s,"ready":%s,"problem":%s}\n' \
    "$1" "$(date +%s)" "$first" "$build" "$2" "$3" > state/page/new
  mv state/page/new state/page/status.json
}
run() { # run STEP "What is happening" command...
  local step=$1 text=$2 job
  shift 2
  tell "$step" false false
  printf '%s ' "$text"
  "$@" > "$log" 2>&1 9>&- &
  job=$!
  while kill -0 "$job" 2> /dev/null; do sleep 2; printf '.'; done
  if wait "$job"; then echo " done"; return; fi
  tell "$step" false true
  printf '\n\nThis step did not work. The last lines say why:\n\n'
  tail -30 "$log"
  printf '\nClose this tab and open the trial again: it then tries once more.\n'
  printf 'If it stops again, copy the lines above and send them to your developer.\n'
  exit 1
}

for _ in $(seq 1 60); do docker info > /dev/null 2>&1 && break; sleep 1; done
docker info > /dev/null 2>&1 || { echo "Docker is not running on this computer."; exit 1; }
first=$([ -z "$(built)" ] && echo true || echo false)
build=$([ "$(built)" = "$TRIAL_VERSION" ] && echo false || echo true)
open_page() { compose up -d --wait --wait-timeout 60 door; }
if [ "${1:-}" = page ]; then
  [ -e state/page/status.json ] || tell 1 false false
  open_page
  exit
fi

printf '\nYour website: %s\n' "$TRIAL_ADDRESS"
echo "It opens in a new tab and shows the progress. If no tab opens, hold Ctrl (on a Mac: Cmd)"
echo "and click the address above."
if [ "$first" = true ]; then
  echo "The first start takes 5 to 10 minutes. After that it takes about one minute."
elif [ "$build" = true ]; then
  echo "There is a newer version, so this start takes a few minutes longer."
fi
echo
run 1 "Opening the start page" open_page
[ "$first" = false ] || run 1 "Getting the database and the mailbox" compose pull --quiet postgres redis emails
[ "$build" = false ] || run 2 "Building the website" compose build prepare
run 3 "Starting the website" compose up -d --wait --wait-timeout 300
run 4 "Adding sample clients and chats" compose exec -T api node .devcontainer/samples.mjs
tell 5 true false
cat <<EOF

Ready: $TRIAL_ADDRESS

To sign in by hand:
  You, the super admin   admin@portalflow.example
  A client               owner@lotus.example
  Password for both      LocalPortalFlow!2026

It goes to sleep after about 30 minutes without use. Open the trial again to wake it up.
EOF
