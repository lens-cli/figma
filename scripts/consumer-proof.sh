#!/usr/bin/env bash
# Consumer proof for @lens-cli/figma.
#
# Packs the lens CLI and the Figma package, installs both into a throwaway
# consumer with an isolated HOME, and exercises the installed bin. No
# workspace links and no sibling checkout: this is what npm gives a consumer.
set -euo pipefail

FIGMA_REPO="${FIGMA_REPO:-$(cd "$(dirname "$0")/.." && pwd)}"
LENS_REPO="${LENS_REPO:-$HOME/Documents/Codebases/lens-cli}"
WORK="$(mktemp -d /tmp/lens-figma-consumer-XXXXXX)"
export HOME="$WORK/home"
mkdir -p "$HOME/.lens"

pass() { printf '  PASS  %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; exit 1; }

cd "$WORK"
npm init -y >/dev/null

echo "Packing artifacts"
LENS_TGZ=$(cd "$LENS_REPO" && npm pack --silent --pack-destination "$WORK" | tail -1)
FIGMA_TGZ=$(cd "$FIGMA_REPO/packages/figma" && npm pack --silent --pack-destination "$WORK" | tail -1)
[ -f "$WORK/$LENS_TGZ" ] || fail "lens tarball missing"
[ -f "$WORK/$FIGMA_TGZ" ] || fail "figma tarball missing"
pass "packed $LENS_TGZ and $FIGMA_TGZ"

echo "Installing into a clean consumer"
# The dependency range points at the registry. The override keeps the proof
# honest without publishing first: npm still resolves and installs the real
# dependency graph, just from the tarball beside it.
cat > package.json <<JSON
{
  "name": "lens-figma-consumer-proof",
  "private": true,
  "overrides": {
    "@lens-cli/lens": "file:./$LENS_TGZ"
  }
}
JSON
npm install --silent "./$FIGMA_TGZ" >/dev/null
[ -d "$WORK/node_modules/@lens-cli/lens" ] || fail "the lens dependency was not installed"
pass "installed the figma package and its lens dependency"

echo "Bins"
[ -x "$WORK/node_modules/.bin/lens-figma" ] || fail "lens-figma is not installed"
"./node_modules/.bin/lens-figma" --help >/dev/null || fail "lens-figma --help failed"
pass "lens-figma --help"

echo "Package contract"
node <<'NODE' || exit 1
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const figmaPkg = require("@lens-cli/figma/package.json");
if (figmaPkg.dependencies?.["@lens-cli/lens"] !== "^1.0.1") {
  throw new Error(`unexpected lens dependency: ${JSON.stringify(figmaPkg.dependencies)}`);
}
const lensPkg = require("@lens-cli/lens/package.json");
const [major, minor, patch] = lensPkg.version.split(".").map(Number);
const satisfies = major === 1 && (minor > 0 || patch >= 1);
if (!satisfies) throw new Error(`lens ${lensPkg.version} does not satisfy ^1.0.1`);
console.log(`  PASS  figma depends on @lens-cli/lens ${figmaPkg.dependencies["@lens-cli/lens"]} (installed ${lensPkg.version})`);

const recipes = require("@lens-cli/lens/figma-browser");
if (!Array.isArray(recipes.RECIPE_NAMES) || recipes.RECIPE_NAMES.length !== 34) {
  throw new Error(`expected 34 browser recipes, got ${recipes.RECIPE_NAMES?.length}`);
}
const operations = require("@lens-cli/figma/src/figma/operations.cjs");
if (typeof operations.createFigmaOperations !== "function") throw new Error("operations did not load");
console.log("  PASS  the 34 browser recipes come from @lens-cli/lens and the figma operations load");

const pluginManifest = path.join(
  path.dirname(require.resolve("@lens-cli/figma/package.json")),
  "src",
  "figma-plugin",
  "manifest.json",
);
if (!fs.existsSync(pluginManifest)) throw new Error("plugin manifest is not shipped");
const bundle = path.join(path.dirname(pluginManifest), "code.js");
execFileSync(process.execPath, ["--check", bundle]);
console.log("  PASS  the companion plugin and a parseable code.js ship with the package");

const { PNG } = require("pngjs");
const { comparePngBuffers } = require("@lens-cli/figma/src/figma/diff/pixels.cjs");
const makePng = (rgba) => {
  const png = new PNG({ width: 2, height: 2 });
  for (let i = 0; i < png.data.length; i += 4) png.data.set(rgba, i);
  return PNG.sync.write(png);
};
const identical = comparePngBuffers(makePng([255, 255, 255, 255]), makePng([255, 255, 255, 255]));
if (identical.ae !== 0) throw new Error(`identical images reported ${identical.ae} differing pixels`);
const different = comparePngBuffers(makePng([255, 255, 255, 255]), makePng([0, 0, 0, 255]));
if (different.ae !== 4) throw new Error(`different images reported ${different.ae} differing pixels`);
console.log("  PASS  pixel diff runs in-process with no external binary");
NODE

echo "Transport detection without Figma"
export LENS_FIGMA_SOCK="$WORK/figma.sock"
export LENS_FIGMA_PLUGIN_SOCK="$WORK/figma-plugin.sock"
export LENS_FIGMA_PID="$WORK/figma.pid"
export LENS_FIGMA_LOG="$WORK/figma.log"
export LENS_FIGMA_PLUGIN_PORT="18499"

OUT="$(./node_modules/.bin/lens-figma status 2>&1)" || fail "status failed without Figma: $OUT"
node -e '
const parsed = JSON.parse(process.argv[1]);
if (parsed.connected !== false) throw new Error("status should report connected:false without Figma");
if (!parsed.transport) throw new Error("status should name the transport");
' "$OUT"
pass "status reports a disconnected transport instead of crashing"

echo "Plugin server"
OUT="$(./node_modules/.bin/lens-figma plugin-status 2>&1)" || fail "plugin-status failed: $OUT"
case "$OUT" in
  *"Plugin not connected"*) ;;
  *) fail "plugin-status should report a disconnected plugin, got: $OUT" ;;
esac
pass "plugin-status reports a disconnected plugin on an isolated socket"

./node_modules/.bin/lens-figma plugin-server > "$WORK/plugin-server.out" 2>&1 &
SRV=$!
for _ in $(seq 1 50); do
  [ -S "$LENS_FIGMA_PLUGIN_SOCK" ] && break
  sleep 0.1
done
if [ ! -S "$LENS_FIGMA_PLUGIN_SOCK" ]; then
  kill "$SRV" 2>/dev/null || true
  fail "plugin-server did not listen on $LENS_FIGMA_PLUGIN_SOCK: $(cat "$WORK/plugin-server.out")"
fi
kill "$SRV" 2>/dev/null || true
wait "$SRV" 2>/dev/null || true
pass "plugin-server starts and listens on its socket"

echo "Argument handling"
if ./node_modules/.bin/lens-figma tree --tab-id abc >/dev/null 2>&1; then
  fail "a non-numeric tab id should exit non-zero"
fi
pass "rejects a non-numeric --tab-id"

echo "Daemon lifecycle"
./node_modules/.bin/lens-figma daemon status >/dev/null 2>&1 || fail "daemon status failed"
pass "daemon status runs without a daemon"

echo "Consumer proof passed in $WORK"
