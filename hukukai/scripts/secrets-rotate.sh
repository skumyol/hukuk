#!/usr/bin/env bash
set -euo pipefail

# SPEC-007 §3 (D10) — Rotate the age key used for SOPS encryption.
# Generates a new age key, re-encrypts secrets.enc.yaml with the new key,
# and updates .sops.yaml.
#
# Usage:
#   SOPS_AGE_KEY_FILE=/old/age.key ./scripts/secrets-rotate.sh /new/age.key

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

SOPS_CONFIG="${ROOT_DIR}/.sops.yaml"
ENCRYPTED_FILE="${ROOT_DIR}/secrets.enc.yaml"

if [[ $# -lt 1 ]]; then
  echo "Usage: SOPS_AGE_KEY_FILE=/old/age.key $0 /new/age.key" >&2
  exit 1
fi

NEW_KEY_FILE="$1"

if [[ -z "${SOPS_AGE_KEY_FILE:-}" && -z "${SOPS_AGE_KEY:-}" ]]; then
  echo "[secrets-rotate] ERROR: SOPS_AGE_KEY_FILE (old key) must be set" >&2
  exit 1
fi

if ! command -v sops &>/dev/null || ! command -v age-keygen &>/dev/null; then
  echo "[secrets-rotate] ERROR: sops and age-keygen required. Install: brew install sops age" >&2
  exit 1
fi

if [[ ! -f "$ENCRYPTED_FILE" ]]; then
  echo "[secrets-rotate] ERROR: $ENCRYPTED_FILE not found." >&2
  exit 1
fi

# Generate new key if it doesn't exist
if [[ ! -f "$NEW_KEY_FILE" ]]; then
  echo "[secrets-rotate] Generating new age key: $NEW_KEY_FILE"
  age-keygen -o "$NEW_KEY_FILE" 2>/dev/null
  chmod 600 "$NEW_KEY_FILE"
fi

NEW_PUBLIC_KEY=$(age-keygen -y "$NEW_KEY_FILE")
if [[ ! "$NEW_PUBLIC_KEY" =~ ^age1 ]]; then
  echo "[secrets-rotate] ERROR: Invalid new public key" >&2
  exit 1
fi

echo "[secrets-rotate] New public key: $NEW_PUBLIC_KEY"

# Decrypt with old key, re-encrypt with new key
echo "[secrets-rotate] Re-encrypting secrets with new key…"
TMP_FILE=$(mktemp)
trap 'rm -f "$TMP_FILE"' EXIT

sops --decrypt "$ENCRYPTED_FILE" > "$TMP_FILE"

# Update .sops.yaml with new public key
OLD_PUBLIC_KEY=$(grep -oE 'age1[a-z0-9]+' "$SOPS_CONFIG" | head -1)
if [[ -z "$OLD_PUBLIC_KEY" ]]; then
  echo "[secrets-rotate] ERROR: Could not extract old key from .sops.yaml" >&2
  exit 1
fi

SOPS_AGE_KEY_FILE="$NEW_KEY_FILE" sops --encrypt "$TMP_FILE" > "$ENCRYPTED_FILE"
chmod 600 "$ENCRYPTED_FILE"

sed -i.bak "s|${OLD_PUBLIC_KEY}|${NEW_PUBLIC_KEY}|g" "$SOPS_CONFIG"
rm -f "${SOPS_CONFIG}.bak"

# Verify
if SOPS_AGE_KEY_FILE="$NEW_KEY_FILE" sops --decrypt "$ENCRYPTED_FILE" > /dev/null 2>&1; then
  echo "[secrets-rotate] ✅ Rotation successful. New key verified."
else
  echo "[secrets-rotate] ERROR: Verification failed! Old key may still be needed." >&2
  exit 1
fi

echo ""
echo "[secrets-rotate] ⚠️  IMPORTANT:"
echo "  1. Securely store the new key: $NEW_KEY_FILE"
echo "  2. The old key can be destroyed once all services are restarted"
echo "  3. Restart all services to pick up the new decrypted .env"
echo "  4. Update any CI/CD secrets referencing the old key"
