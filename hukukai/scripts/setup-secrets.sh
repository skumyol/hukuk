#!/usr/bin/env bash
set -euo pipefail

# T5 — Secrets setup script
# Generates age keypair, updates .sops.yaml, encrypts secrets.example.yaml
#
# Usage:
#   ./scripts/setup-secrets.sh [--key-path ./keys/age.key]
#
# Prerequisites:
#   brew install sops age

KEY_PATH="${1:-./keys/age.key}"
SOPS_CONFIG=".sops.yaml"
SECRETS_TEMPLATE="secrets.example.yaml"
SECRETS_ENC="secrets.enc.yaml"

# Check prerequisites
if ! command -v sops &>/dev/null; then
  echo "Error: sops is not installed. Install with: brew install sops"
  exit 1
fi

if ! command -v age-keygen &>/dev/null; then
  echo "Error: age is not installed. Install with: brew install age"
  exit 1
fi

# Check if key already exists
if [[ -f "$KEY_PATH" ]]; then
  echo "Age key already exists at $KEY_PATH"
else
  echo "Generating age keypair at $KEY_PATH..."
  mkdir -p "$(dirname "$KEY_PATH")"
  age-keygen -o "$KEY_PATH"
  chmod 600 "$KEY_PATH"
  echo "Private key saved to $KEY_PATH"
  echo "IMPORTANT: Store this key outside the repo (e.g. 1Password). Never commit it."
fi

# Extract public key
PUBLIC_KEY=$(age-keygen -y "$KEY_PATH")
echo "Public key: $PUBLIC_KEY"

# Update .sops.yaml with real public key
if [[ -f "$SOPS_CONFIG" ]]; then
  if grep -q "age1REPLACE_WITH_YOUR_PUBLIC_KEY" "$SOPS_CONFIG"; then
    echo "Updating $SOPS_CONFIG with real public key..."
    sed -i.bak "s/age1REPLACE_WITH_YOUR_PUBLIC_KEY/${PUBLIC_KEY}/" "$SOPS_CONFIG"
    rm -f "${SOPS_CONFIG}.bak"
    echo "Updated $SOPS_CONFIG"
  else
    echo "$SOPS_CONFIG already has a real age key configured"
  fi
else
  echo "Creating $SOPS_CONFIG..."
  cat > "$SOPS_CONFIG" <<EOF
creation_rules:
  - path_regex: secrets.*\.yaml$
    age: "${PUBLIC_KEY}"
EOF
fi

# Encrypt secrets template
if [[ -f "$SECRETS_TEMPLATE" ]]; then
  echo "Encrypting $SECRETS_TEMPLATE → $SECRETS_ENC..."
  SOPS_AGE_KEY_FILE="$KEY_PATH" sops --encrypt "$SECRETS_TEMPLATE" > "$SECRETS_ENC"
  echo "Encrypted secrets saved to $SECRETS_ENC"
else
  echo "Warning: $SECRETS_TEMPLATE not found, skipping encryption"
fi

# Verify decryption roundtrip
if [[ -f "$SECRETS_ENC" ]]; then
  echo "Verifying decryption roundtrip..."
  if SOPS_AGE_KEY_FILE="$KEY_PATH" sops --decrypt "$SECRETS_ENC" > /dev/null 2>&1; then
    echo "✓ Decryption verified successfully"
  else
    echo "✗ Decryption verification failed!"
    exit 1
  fi
fi

echo ""
echo "Setup complete!"
echo "  - Private key: $KEY_PATH (store outside repo!)"
echo "  - SOPS config: $SOPS_CONFIG"
echo "  - Encrypted secrets: $SECRETS_ENC"
echo ""
echo "To edit encrypted secrets:"
echo "  SOPS_AGE_KEY_FILE=$KEY_PATH sops $SECRETS_ENC"
echo ""
echo "To decrypt at deploy time:"
echo "  SOPS_AGE_KEY_FILE=$KEY_PATH sops --decrypt $SECRETS_ENC > .env"
