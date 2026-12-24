#!/bin/bash
# Build all Sculta assets to GLB, then convert to game/src/assets3d.js.
# Sculta binary: ~/workspace/sculta/target/release/sculta (built from the
# wrong-nebula/sculta repo, GPL-3.0 — see NOTICE.md in the repo root).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCULTA="$HOME/workspace/sculta/target/release/sculta"
PIPE_DIR="$ROOT/assets/sculta"
GLB_DIR="$ROOT/assets/glb"
mkdir -p "$GLB_DIR"
fail=0
for f in "$PIPE_DIR"/*.pipe; do
  name="$(basename "$f" .pipe)"
  if ! "$SCULTA" eval --out "$GLB_DIR/$name.glb" "$f" > /tmp/sculta-build-$name.log 2>&1; then
    echo "FAIL $name"
    tail -5 /tmp/sculta-build-$name.log
    fail=1
  else
    tris=$(grep -o 'F=[0-9]*' /tmp/sculta-build-$name.log | tail -1)
    echo "ok   $name ($tris)"
  fi
done
[ "$fail" = 1 ] && exit 1
node "$ROOT/tools/glb2js.mjs" "$GLB_DIR" "$ROOT/game/src/assets3d.js"
