#!/bin/sh
# Builds the upload file from the last commit, leaving out the demo seed and local tooling.
set -eu
cd "$(dirname "$0")/.."
mkdir -p deploy
git archive --format=zip -o deploy/social101-erp.zip HEAD -- . ':(exclude)prisma/seed.ts' ':(exclude).claude'
echo "Wrote deploy/social101-erp.zip from commit $(git rev-parse --short HEAD)"
