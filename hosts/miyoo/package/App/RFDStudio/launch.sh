#!/bin/sh
cd "$(dirname "$0")" || exit 1
chmod a+x ./miyoo-host
./miyoo-host --root content --screens content/screens --game chimera_wilds > run.log 2>&1
