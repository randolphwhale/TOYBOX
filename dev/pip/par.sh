#!/bin/sh
# dev/pip/par.sh OUT scene...   films scenes three at a time
out=$1; shift
[ $# -eq 0 ] && set -- $(node -e "import('$PWD/dev/pip/scenes.mjs').then(m=>console.log(Object.keys(m.SCENES).join(' ')))")
printf '%s$\n' "$@" | xargs -P 3 -n 6 node dev/pip/shoot.mjs --out "$out"
