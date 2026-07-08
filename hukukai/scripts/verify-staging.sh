#!/usr/bin/env bash
set -euo pipefail

# O2 — Staging verification script
# Smoke tests against staging URL

STAGING_URL="${STAGING_URL:-https://staging.hukukai.local}"
errors=0

echo "Running smoke tests against: $STAGING_URL"

# Health check
echo -n "  Health endpoint... "
if curl -sf "${STAGING_URL}/api/health" > /dev/null 2>&1; then
  echo "✓"
else
  echo "✗"
  errors=$((errors + 1))
fi

# Web app loads
echo -n "  Web app loads... "
if curl -sf "${STAGING_URL}" > /dev/null 2>&1; then
  echo "✓"
else
  echo "✗"
  errors=$((errors + 1))
fi

# API responds (unauthorized is OK — means it's running)
echo -n "  API responds... "
status=$(curl -s -o /dev/null -w "%{http_code}" "${STAGING_URL}/api/matter.list" 2>/dev/null || echo "000")
if [[ "$status" == "401" || "$status" == "403" ]]; then
  echo "✓ (status: $status)"
else
  echo "✗ (status: $status)"
  errors=$((errors + 1))
fi

# TLS certificate valid
echo -n "  TLS certificate... "
if echo | timeout 5 openssl s_client -connect "$(echo $STAGING_URL | sed 's|https://||;s|/.*||')":443 -servername "$(echo $STAGING_URL | sed 's|https://||;s|/.*||')" 2>/dev/null | grep -q "Verify return code: 0"; then
  echo "✓"
else
  echo "⚠ (self-signed or invalid cert)"
fi

echo ""
if [[ $errors -gt 0 ]]; then
  echo "$errors smoke test(s) failed"
  exit 1
fi

echo "All smoke tests passed"
