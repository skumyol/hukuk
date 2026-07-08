#!/usr/bin/env bash
set -euo pipefail

# T5 — Secrets verification script (CI-safe, no key needed)
# Validates that SOPS config exists and secrets.enc.yaml is valid YAML
# Does NOT decrypt — safe to run in CI without the age key

SOPS_CONFIG=".sops.yaml"
SECRETS_ENC="secrets.enc.yaml"

errors=0

# Check SOPS config exists
if [[ ! -f "$SOPS_CONFIG" ]]; then
  echo "✗ .sops.yaml not found"
  errors=$((errors + 1))
else
  echo "✓ .sops.yaml exists"
  
  # Check for placeholder key
  if grep -q "age1REPLACE_WITH_YOUR_PUBLIC_KEY" "$SOPS_CONFIG"; then
    echo "✗ .sops.yaml still has placeholder age key"
    errors=$((errors + 1))
  else
    echo "✓ .sops.yaml has real age key configured"
  fi
fi

# Check encrypted secrets file exists
if [[ ! -f "$SECRETS_ENC" ]]; then
  echo "⚠ $SECRETS_ENC not found (run ./scripts/setup-secrets.sh to create)"
  # Non-fatal in CI — may not have age key available
else
  echo "✓ $SECRETS_ENC exists"
  
  # Check it's valid SOPS-encrypted YAML (has sops metadata)
  if grep -q "sops:" "$SECRETS_ENC" && grep -q "age:" "$SECRETS_ENC"; then
    echo "✓ $SECRETS_ENC has SOPS metadata"
  else
    echo "✗ $SECRETS_ENC missing SOPS metadata — may not be properly encrypted"
    errors=$((errors + 1))
  fi
fi

# Check .gitignore protects age keys
if [[ -f ".gitignore" ]]; then
  if grep -q "age.key\|\.key$" ".gitignore"; then
    echo "✓ .gitignore protects age keys"
  else
    echo "⚠ .gitignore may not protect age keys — verify *.key patterns"
  fi
fi

if [[ $errors -gt 0 ]]; then
  echo ""
  echo "$errors error(s) found"
  exit 1
fi

echo ""
echo "Secrets validation passed"
