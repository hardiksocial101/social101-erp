#!/bin/sh
# Copies the whole project history somewhere other than this folder: pushes to the remote
# repository if one is set up, writes a single-file copy under deploy/, and puts that file on the
# company Google Drive when Drive for desktop is signed in. The live database is not included.
set -eu
cd "$(dirname "$0")/.."
mkdir -p deploy
file="deploy/social101-erp-code-$(date +%Y-%m-%d).bundle"
git bundle create "$file" --all >/dev/null 2>&1
git bundle verify "$file" >/dev/null 2>&1
echo "Wrote $file"
if git remote get-url origin >/dev/null 2>&1; then
  git push --all origin && echo "Pushed to $(git remote get-url origin)"
else
  echo "No remote repository set up yet, so nothing was pushed."
fi
for drive in "$HOME/Library/CloudStorage/GoogleDrive-"*@social101.in; do
  [ -d "$drive/My Drive" ] || continue
  mkdir -p "$drive/My Drive/Social101 ERP backups"
  cp "$file" "$drive/My Drive/Social101 ERP backups/"
  echo "Copied to the company Drive."
done
