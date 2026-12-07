#!/bin/sh
# Cloudflare mirror of the game (Workers Builds project, static assets only; see wrangler.jsonc).
# Ships the same build as GitHub Pages: same ?v= stamp (first 8 chars of the commit) and same files, so every
# sha256 in ludo.json matches GitHub's and Ludo can download any file from either host.
set -e
cd "$(dirname "$0")/../.."
# Pages only redeploys when these paths change, so stamp with the last commit that touched them (as Pages did).
SHA=$(git log -1 --format=%H -- lowtide .github/scripts .github/workflows/pages.yml 2>/dev/null || true)
SHA="${SHA:-${WORKERS_CI_COMMIT_SHA:-${CF_PAGES_COMMIT_SHA:-local}}}"
V=$(echo "$SHA" | cut -c1-8)
rm -rf _site && cp -r lowtide _site && rm -rf _site/tools _site/README.md
grep -rlZ --include='*.html' --include='*.js' --include='*.css' '?v=dev' _site | xargs -0 -r sed -i "s/?v=dev/?v=$V/g"
# Ludo downloads from here cross-origin: allow it, and never cache the manifest
cat > _site/_headers <<'EOF'
/*
  Access-Control-Allow-Origin: *
  X-Content-Type-Options: nosniff
/ludo.json
  Cache-Control: no-store
EOF
python3 .github/scripts/ludo_manifest.py _site vela-keys "$(date -u +%y.%m)-cf.$(echo "$SHA" | cut -c1-7)" --releases _site/releases.json _headers
