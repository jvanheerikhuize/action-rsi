#!/usr/bin/env bash
# Add the audit results in DIR (<repo>.json files) to the data branch, under logs/history/<date>/.
# The default branch takes no direct pushes, so the history has a branch of its own.
# Usage: save-history.sh DIR   (inside a checkout whose `origin` may be pushed to)
set -euo pipefail

BRANCH=audit-history
src=$1
date=$(date -u +%Y-%m-%d)

shopt -s nullglob
results=("$src"/*.json)
if [ ${#results[@]} -eq 0 ]; then
  echo "No audit results to save."
  exit 0
fi

tree=$(mktemp -d)
trap 'git worktree remove --force "$tree"' EXIT
git fetch -q --depth=1 origin "$BRANCH"
git worktree add -q --detach "$tree" FETCH_HEAD

# Another run may push in between: start again from its commit.
for _ in 1 2 3 4 5; do
  mkdir -p "$tree/logs/history/$date"
  cp "${results[@]}" "$tree/logs/history/$date/"
  git -C "$tree" add logs/history
  if git -C "$tree" diff --cached --quiet; then
    echo "The audit history is already up to date."
    exit 0
  fi
  git -C "$tree" -c user.name=rsi-bot -c user.email=rsi-bot@users.noreply.github.com \
    commit -q -m "RSI: audit history $date"
  if git -C "$tree" push -q origin "HEAD:refs/heads/$BRANCH"; then
    echo "Saved ${#results[@]} results to $BRANCH."
    exit 0
  fi
  git fetch -q --depth=1 origin "$BRANCH"
  git -C "$tree" reset -q --hard "$(git rev-parse FETCH_HEAD)"
done
echo "::error::could not push the audit history to $BRANCH"
exit 1
