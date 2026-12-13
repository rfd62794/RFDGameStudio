#!/bin/sh
cd "$(dirname "$0")" || exit 1
chmod a+x ./miyoo-host
./miyoo-host --root content --screens content/screens --game chimera_wilds --saves /mnt/SDCARD/Saves/RFDStudio --harness harness.txt > run.log 2>&1
code=$?
echo "exit $code" >> run.log
sync
exit 0
