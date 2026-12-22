#!/bin/sh
# Haalt de officiële bronnen van buildingSMART op, op een vaste versie, en vergelijkt de plugin ermee.
# Gebruik: npm run test:bsi   (vereist git, node, python3 en internet)
set -e
hier=$(cd "$(dirname "$0")" && pwd)
map=${1:-$(mktemp -d)}
haal() { # repo commit map [paden]
  git init -q "$map/$3" 2>/dev/null; cd "$map/$3"
  git remote add origin "https://github.com/buildingSMART/$1" 2>/dev/null || true
  if [ -n "$4" ]; then git sparse-checkout set --no-cone $4; fi
  git fetch -q --depth 1 --filter=blob:none origin "$2"; git checkout -q FETCH_HEAD; cd - >/dev/null
}
haal ifc-gherkin-rules 981a20665ea362847b6e8c68d38038a32daef5ae regels
haal Standards-builds f310edcb5e6de54c738a80240519d8b9e90b476b schemas "/IFC/RELEASE/IFC2x3/TC1/EXPRESS/* /IFC/RELEASE/IFC4/ADD2_TC1/EXPRESS/* /IFC/RELEASE/IFC4_3/HTML/*.exp"
python3 "$hier/schema-vergelijken.py" "$map/schemas"
node "$hier/testbestanden.js" "$map/regels"
