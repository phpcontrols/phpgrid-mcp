#!/usr/bin/env bash
# Refreshes src/data/api.json and examples.json from a phpGridx checkout.
# Usage: npm run sync-api -- /path/to/phpGridx   (or set PHPGRIDX_DIR)
set -euo pipefail

src="${1:-${PHPGRIDX_DIR:-}}"
if [[ -z "$src" || ! -f "$src/tools/mcp/export-api.php" ]]; then
  echo "Usage: npm run sync-api -- /path/to/phpGridx (or set PHPGRIDX_DIR)" >&2
  exit 1
fi

here="$(cd "$(dirname "$0")/.." && pwd)"
php "$src/tools/mcp/export-api.php" --out="$here/src/data"
