#!/usr/bin/env bash
set -euo pipefail

# SPEC-007 §3 (D10) — Decrypt SOPS-encrypted secrets into .env at deploy time.
# The age private key must be available via SOPS_AGE_KEY_FILE or SOPS_AGE_KEY.
#
# Usage:
#   SOPS_AGE_KEY_FILE=/path/to/age.key ./scripts/secrets-decrypt.sh
#   SOPS_AGE_KEY_FILE=/path/to/age.key ./scripts/secrets-decrypt.sh -o /custom/path/.env

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

ENCRYPTED_FILE="${ENCRYPTED_FILE:-$ROOT_DIR/secrets.enc.yaml}"
OUTPUT_FILE="${2:-$ROOT_DIR/.env}"

if [[ "${1:-}" == "-o" ]]; then
  OUTPUT_FILE="$2"
fi

if [[ -z "${SOPS_AGE_KEY_FILE:-}" && -z "${SOPS_AGE_KEY:-}" ]]; then
  echo "[secrets] ERROR: SOPS_AGE_KEY_FILE or SOPS_AGE_KEY must be set" >&2
  exit 1
fi

if ! command -v sops &>/dev/null; then
  echo "[secrets] ERROR: sops not installed. Install with: brew install sops" >&2
  exit 1
fi

if [[ ! -f "$ENCRYPTED_FILE" ]]; then
  echo "[secrets] ERROR: Encrypted file not found: $ENCRYPTED_FILE" >&2
  exit 1
fi

echo "[secrets] Decrypting $ENCRYPTED_FILE → $OUTPUT_FILE"
sops --decrypt "$ENCRYPTED_FILE" > "$OUTPUT_FILE"
chmod 600 "$OUTPUT_FILE"
echo "[secrets] Done. .env written with 600 permissions."
