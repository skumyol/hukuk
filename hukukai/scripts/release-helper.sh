#!/usr/bin/env bash
set -euo pipefail

# HukukAI Helper — Release packaging script
# Builds the native helper binary, computes SHA-256, signs the update manifest
# with an Ed25519 private key, and optionally code-signs the binary.
#
# Usage:
#   ./scripts/release-helper.sh --version 0.4.0 --channel stable \
#     --signing-key ./keys/ed25519-private.pem \
#     --min-web-version 0.3.0 \
#     [--platforms darwin-arm64,darwin-x64,win32-x64,linux-x64] \
#     [--output-dir ./dist/releases] \
#     [--macos-notarize] \
#     [--windows-authenticode-cert ./certs/authenticode.pfx \
#      --windows-authenticode-password "$PFX_PASSWORD"]
#
# Environment:
#   HUKUKAI_HELPER_RELEASE_KEY  — path to Ed25519 PEM private key (alternative to --signing-key)
#   APPLE_API_KEY_ID            — required if --macos-notarize
#   APPLE_API_ISSUER_ID         — required if --macos-notarize
#   APPLE_API_KEY_PATH          — required if --macos-notarize

VERSION=""
CHANNEL="stable"
MIN_WEB_VERSION=""
SIGNING_KEY=""
PLATFORMS="darwin-arm64,darwin-x64,win32-x64,linux-x64"
OUTPUT_DIR="./dist/releases"
MACOS_NOTARIZE=false
WIN_CERT=""
WIN_CERT_PASSWORD=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version) VERSION="$2"; shift 2 ;;
    --channel) CHANNEL="$2"; shift 2 ;;
    --min-web-version) MIN_WEB_VERSION="$2"; shift 2 ;;
    --signing-key) SIGNING_KEY="$2"; shift 2 ;;
    --platforms) PLATFORMS="$2"; shift 2 ;;
    --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
    --macos-notarize) MACOS_NOTARIZE=true; shift ;;
    --windows-authenticode-cert) WIN_CERT="$2"; shift 2 ;;
    --windows-authenticode-password) WIN_CERT_PASSWORD="$2"; shift 2 ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

if [[ -z "$VERSION" ]]; then echo "Error: --version is required"; exit 1; fi
if [[ -z "$MIN_WEB_VERSION" ]]; then echo "Error: --min-web-version is required"; exit 1; fi

SIGNING_KEY="${SIGNING_KEY:-${HUKUKAI_HELPER_RELEASE_KEY:-}}"
if [[ -z "$SIGNING_KEY" ]]; then echo "Error: --signing-key or HUKUKAI_HELPER_RELEASE_KEY is required"; exit 1; fi
if [[ ! -f "$SIGNING_KEY" ]]; then echo "Error: signing key not found: $SIGNING_KEY"; exit 1; fi

HELPER_SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)/apps/native-helper"
RELEASE_DIR="${OUTPUT_DIR}/${CHANNEL}/${VERSION}"
MANIFEST_FILE="${RELEASE_DIR}/manifest.json"

mkdir -p "$RELEASE_DIR"

PUBLISHED_AT=$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")

echo "==> Building HukukAI Helper v${VERSION} (${CHANNEL})"

# --- Build artifacts per platform ---
ARTIFACTS_JSON="["

IFS=',' read -ra PLATFORM_ARRAY <<< "$PLATFORMS"
FIRST=true

for PLATFORM in "${PLATFORM_ARRAY[@]}"; do
  echo "  -> Building ${PLATFORM}..."

  ARTIFACT_NAME="helper-${VERSION}-${PLATFORM}.zip"
  ARTIFACT_PATH="${RELEASE_DIR}/${ARTIFACT_NAME}"

  # Build the helper binary for the target platform
  # Bun cross-compiles via --target
  case "$PLATFORM" in
    darwin-arm64) BUN_TARGET="bun-darwin-arm64" ;;
    darwin-x64)   BUN_TARGET="bun-darwin-x64" ;;
    win32-x64)    BUN_TARGET="bun-windows-x64" ;;
    linux-x64)    BUN_TARGET="bun-linux-x64" ;;
    *) echo "Error: unknown platform $PLATFORM"; exit 1 ;;
  esac

  BINARY_NAME="hukukai-helper"
  if [[ "$PLATFORM" == win32-* ]]; then
    BINARY_NAME="${BINARY_NAME}.exe"
  fi

  BUILD_DIR="${RELEASE_DIR}/build/${PLATFORM}"
  mkdir -p "$BUILD_DIR"

  (cd "$HELPER_SRC_DIR" && bun build ./src/index.ts --compile --target "$BUN_TARGET" --outfile "${BUILD_DIR}/${BINARY_NAME}") 2>&1

  # --- macOS notarization ---
  if [[ "$MACOS_NOTARIZE" == true && "$PLATFORM" == darwin-* ]]; then
    echo "  -> Notarizing ${PLATFORM} binary..."
    if [[ -z "${APPLE_API_KEY_ID:-}" || -z "${APPLE_API_ISSUER_ID:-}" || -z "${APPLE_API_KEY_PATH:-}" ]]; then
      echo "Error: --macos-notarize requires APPLE_API_KEY_ID, APPLE_API_ISSUER_ID, APPLE_API_KEY_PATH"
      exit 1
    fi
    # Codesign with ad-hoc signature first (real EV cert would be used in CI)
    codesign --force --sign - "${BUILD_DIR}/${BINARY_NAME}"
    # Submit for notarization
    xcrun notarytool submit "${BUILD_DIR}/${BINARY_NAME}" \
      --key-id "$APPLE_API_KEY_ID" \
      --issuer "$APPLE_API_ISSUER_ID" \
      --key "$APPLE_API_KEY_PATH" \
      --wait
    # Staple the ticket
    xcrun stapler staple "${BUILD_DIR}/${BINARY_NAME}"
    echo "  -> Notarization + stapling complete for ${PLATFORM}"
  fi

  # --- Windows Authenticode signing ---
  if [[ -n "$WIN_CERT" && "$PLATFORM" == win32-* ]]; then
    echo "  -> Authenticode signing ${PLATFORM} binary..."
    if [[ ! -f "$WIN_CERT" ]]; then echo "Error: Authenticode cert not found: $WIN_CERT"; exit 1; fi
    if ! command -v osslsigncode &>/dev/null; then
      echo "Error: osslsigncode not found. Install with: brew install osslsigncode"
      exit 1
    fi
    SIGNED_PATH="${BUILD_DIR}/${BINARY_NAME}.signed"
    osslsigncode sign \
      -pkcs12 "$WIN_CERT" \
      -pass "$WIN_CERT_PASSWORD" \
      -t http://timestamp.digicert.com \
      -in "${BUILD_DIR}/${BINARY_NAME}" \
      -out "$SIGNED_PATH"
    mv "$SIGNED_PATH" "${BUILD_DIR}/${BINARY_NAME}"
    echo "  -> Authenticode signing complete for ${PLATFORM}"
  fi

  # Zip the binary
  (cd "$BUILD_DIR" && zip -q -r "$ARTIFACT_PATH" "$BINARY_NAME")

  # Compute SHA-256
  SHA256=$(shasum -a 256 "$ARTIFACT_PATH" | awk '{print $1}')
  BYTE_SIZE=$(stat -f%z "$ARTIFACT_PATH" 2>/dev/null || stat --printf="%s" "$ARTIFACT_PATH" 2>/dev/null)

  ARTIFACT_URL="https://updates.hukukai.test/${CHANNEL}/${VERSION}/${ARTIFACT_NAME}"

  if [[ "$FIRST" == true ]]; then
    FIRST=false
  else
    ARTIFACTS_JSON+=","
  fi

  ARTIFACTS_JSON+=$(cat <<EOF
{
  "platform": "${PLATFORM}",
  "url": "${ARTIFACT_URL}",
  "sha256": "${SHA256}",
  "byteSize": ${BYTE_SIZE}
}
EOF
)

  echo "  -> ${PLATFORM}: sha256=${SHA256:0:16}... size=${BYTE_SIZE}"
done

ARTIFACTS_JSON+="]"

# --- Build and sign the manifest ---
MANIFEST_PAYLOAD=$(cat <<EOF
{"artifacts":${ARTIFACTS_JSON},"channel":"${CHANNEL}","minWebVersion":"${MIN_WEB_VERSION}","publishedAt":"${PUBLISHED_AT}","schemaVersion":1,"version":"${VERSION}"}
EOF
)

# Canonicalize: sort keys (the manifest.ts canonicalize function does this)
CANONICAL_PAYLOAD=$(echo "$MANIFEST_PAYLOAD" | python3 -c "
import json, sys
def canonicalize(value):
    if value is None or not isinstance(value, dict):
        return json.dumps(value)
    if isinstance(value, list):
        return '[' + ','.join(canonicalize(v) for v in value) + ']'
    entries = sorted(value.items())
    return '{' + ','.join(f'{json.dumps(k)}:{canonicalize(v)}' for k, v in entries) + '}'
print(canonicalize(json.load(sys.stdin)))
")

SIGNATURE=$(echo -n "$CANONICAL_PAYLOAD" | openssl pkeyutl -sign -inkey "$SIGNING_KEY" | base64)

# Write final manifest with signature
cat > "$MANIFEST_FILE" <<EOF
{
  "schemaVersion": 1,
  "version": "${VERSION}",
  "channel": "${CHANNEL}",
  "minWebVersion": "${MIN_WEB_VERSION}",
  "publishedAt": "${PUBLISHED_AT}",
  "artifacts": ${ARTIFACTS_JSON},
  "signature": "${SIGNATURE}"
}
EOF

echo ""
echo "==> Release ${VERSION} (${CHANNEL}) packaged successfully"
echo "    Manifest: ${MANIFEST_FILE}"
echo "    Artifacts: ${RELEASE_DIR}/"
echo ""
echo "    Verify with:"
echo "    bun test apps/native-helper/src/updates/manifest.test.ts"
