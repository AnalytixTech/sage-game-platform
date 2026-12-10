#!/usr/bin/env bash
# Deploy SageGames from this computer, without GitHub Actions or the registry.
#
#   deploy/local-deploy.sh                          # deploy origin/main (fetched first)
#   deploy/local-deploy.sh --ref <sha>              # a different commit (rollback)
#   deploy/local-deploy.sh --dry-run                # build only, change nothing on the server
#   deploy/local-deploy.sh --install-server-script  # also reinstall deploy/remote-deploy.sh as
#                                                   # /usr/local/bin/sagegames-deploy first
#
# Needs: Docker running here and `ssh sageanalytix-vps` working (your own key).
# The server builds the image from the commit itself, so this only checks the commit is on
# origin and starts the server script.
# The switch on the server is /usr/local/bin/sagegames-deploy, the same script GitHub deploys use:
# health check, rollback and one lock.
set -euo pipefail

SSH_HOST=${DEPLOY_SSH_HOST:-sageanalytix-vps}
REGISTRY=ghcr.io/analytixtech
BRANCH=main
SERVER_SCRIPT=/usr/local/bin/sagegames-deploy

log() { printf '\033[1m[sagegames-local-deploy]\033[0m %s\n' "$*"; }
fail() { printf '[sagegames-local-deploy] ERROR: %s\n' "$*" >&2; exit 1; }
host_path() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi; }

REF=""
DRY_RUN=0
INSTALL_SCRIPT=0
while [ $# -gt 0 ]; do
  case "$1" in
    --ref) shift; REF=${1:?--ref needs a commit} ;;
    --dry-run) DRY_RUN=1 ;;
    --install-server-script) INSTALL_SCRIPT=1 ;;
    -h | --help) sed -n '2,14p' "$0"; exit 0 ;;
    *) fail "unknown option $1" ;;
  esac
  shift
done

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
if [ -z "$REF" ]; then
  git fetch -q origin "$BRANCH" || fail "could not fetch origin/$BRANCH"
  REF=origin/$BRANCH
fi
SHA=$(git rev-parse --verify "$REF^{commit}") || fail "unknown commit $REF"
SHORT=${SHA:0:7}
install_script() {
  [ "$INSTALL_SCRIPT" = 1 ] || return 0
  log "installing deploy/remote-deploy.sh as $SERVER_SCRIPT"
  git show "$SHA:deploy/remote-deploy.sh" |
    ssh "$SSH_HOST" "cat > $SERVER_SCRIPT.new && chmod 755 $SERVER_SCRIPT.new && mv $SERVER_SCRIPT.new $SERVER_SCRIPT" ||
    fail "could not install the server script"
}

# This product's server script builds the commit itself (it must be on origin/$BRANCH).
git merge-base --is-ancestor "$SHA" "origin/$BRANCH" || fail "$SHORT is not on origin/$BRANCH: push or merge it first"
[ "$DRY_RUN" = 0 ] || { log "dry run: $SHORT is on origin/$BRANCH and would be built on the server; nothing sent"; exit 0; }
install_script

log "switching on the server"
ssh "$SSH_HOST" "SSH_ORIGINAL_COMMAND='deploy $SHA' $SERVER_SCRIPT < /dev/null" ||
  fail "the server did not accept the new version (it rolled back if it could)"

for u in https://sagegames.sageanalytix.cloud/healthz; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$u" || true)
  if [ "$code" = 200 ]; then log "ok $u"; else fail "NOT OK ($code) $u"; fi
done
log "done: $SHORT is live"
