#!/usr/bin/env bash
# Fails if the repository contains anything that must not be shared: a
# committed .env file, or something that looks like a real token or key.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

status=0
if git ls-files | grep -E '(^|/)\.env(\..*)?$' | grep -v '\.env\.example$'; then
  echo "error: .env files are committed (above)" >&2
  status=1
fi

# Bearer tokens with a real value, private keys, and common token prefixes.
pattern='Bearer[ %20]+[A-Za-z0-9_\-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|auth_[A-Za-z0-9]{20,}|sk_live_|ghp_[A-Za-z0-9]{20,}'
if git grep -nIE "$pattern" -- . ':!scripts/check-shareable.sh' ':!**/package-lock.json' ':!**/uv.lock'; then
  echo "error: possible secrets (above)" >&2
  status=1
fi
exit $status
