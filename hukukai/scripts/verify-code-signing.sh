#!/usr/bin/env bash
set -euo pipefail

# T6 — Code signing verification script
# Checks if native helper binary is properly signed on macOS/Windows

BINARY_PATH="${1:-./dist/releases/hukukai-helper}"
PLATFORM="${2:-$(uname -s)}"

case "$PLATFORM" in
  Darwin)
    if [[ ! -f "$BINARY_PATH" ]]; then
      echo "✗ Binary not found: $BINARY_PATH"
      exit 1
    fi
    
    echo "Checking macOS code signature..."
    if codesign -v "$BINARY_PATH" 2>&1; then
      echo "✓ Binary is code-signed"
      
      # Check notarization
      echo "Checking notarization staple..."
      if xcrun stapler validate "$BINARY_PATH" 2>&1; then
        echo "✓ Notarization staple valid"
      else
        echo "⚠ Notarization staple missing or invalid"
      fi
      
      # Show signature details
      codesign -dv --verbose=2 "$BINARY_PATH" 2>&1 | head -10
    else
      echo "✗ Binary is NOT code-signed"
      echo "  Sign with: codesign --force --sign 'Developer ID Application: ...' $BINARY_PATH"
      exit 1
    fi
    ;;
    
  MINGW*|MSYS*|CYGWIN*)
    if [[ ! -f "$BINARY_PATH" ]]; then
      echo "✗ Binary not found: $BINARY_PATH"
      exit 1
    fi
    
    echo "Checking Windows Authenticode signature..."
    if command -v osslsigncode &>/dev/null; then
      if osslsigncode verify "$BINARY_PATH" 2>&1; then
        echo "✓ Binary has Authenticode signature"
      else
        echo "✗ Binary is NOT Authenticode-signed"
        echo "  Sign with: osslsigncode sign -certs cert.pfx -password *** -in $BINARY_PATH -out signed.exe"
        exit 1
      fi
    else
      echo "⚠ osslsigncode not installed — cannot verify Authenticode signature"
      echo "  Install with: brew install osslsigncode"
    fi
    ;;
    
  Linux)
    echo "Linux binaries do not require code signing"
    ;;
    
  *)
    echo "Unknown platform: $PLATFORM"
    exit 1
    ;;
esac

echo ""
echo "Code signing verification complete"
