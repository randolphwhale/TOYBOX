#!/bin/bash
# bash bake.sh LEVEL.json OUT.bin [MB]   (see bake.mjs)
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d); cp "$here/bake.mjs" "$tmp/"; cd /home/user/toybox && NODE_PATH=/home/user/toybox/node_modules node_modules/.bin/esbuild "$tmp/bake.mjs" --bundle --platform=node --format=esm --outfile="$tmp/b.mjs" --log-level=error && cd - >/dev/null && node "$tmp/b.mjs" "$@"; rm -rf "$tmp"
