#!/usr/bin/env bash
# Keeps the newest build files on a branch of their own, with no history: keep.sh <branch> <files...>
set -euo pipefail
branch=$1; shift
dir=$(mktemp -d)
for f in "$@"; do split -b 90m -d -a 2 "$f" "$dir/$(basename "$f").part"; done
cd "$dir"; sha256sum -- * > SHA256SUMS
git init -q -b "$branch"; git add -A
git -c user.name=builds -c user.email=builds@users.noreply.github.com commit -qm "Build of ${GITHUB_SHA::7}"
git push -qf "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" "$branch"
