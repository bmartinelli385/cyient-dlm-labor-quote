#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "1/3 Building React + TypeScript + Tailwind production bundle..."
cd "$ROOT_DIR"
npm run build

echo "2/3 Copying dist/ into desktop/web/ for Go embed..."
rm -rf "$ROOT_DIR/desktop/web"
cp -R "$ROOT_DIR/dist" "$ROOT_DIR/desktop/web"

if [[ ! -f "$ROOT_DIR/desktop/web/index.html" ]]; then
  echo "ERROR: desktop/web/index.html missing after copy" >&2
  exit 1
fi
compgen -G "$ROOT_DIR/desktop/web/assets/*.js" > /dev/null || {
  echo "ERROR: no JS bundle found in desktop/web/assets after copy" >&2
  exit 1
}

mkdir -p "$ROOT_DIR/release"

echo "3/3 Cross-compiling self-contained Windows x64 executable..."
cd "$ROOT_DIR/desktop"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build \
  -ldflags="-H=windowsgui -s -w" \
  -o "$ROOT_DIR/release/Cyient-DLM-Labor-Quote.exe" .

echo "Also building Linux x64 binary for local verification..."
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build \
  -ldflags="-s -w" \
  -o "$ROOT_DIR/release/cyient-dlm-labor-quote-linux" .

ls -lh "$ROOT_DIR/release/"
file "$ROOT_DIR/release/Cyient-DLM-Labor-Quote.exe"
file "$ROOT_DIR/release/cyient-dlm-labor-quote-linux"
