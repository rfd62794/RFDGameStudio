#!/bin/sh
cd "$(dirname "$0")" || exit 1
chmod a+x ./miyoo-host
./miyoo-host --root content --screens content/screens --game chimera_wilds --saves /mnt/SDCARD/Saves/RFDStudio --harness harness.txt > run.log 2>&1
code=$?
# ship.ps1 stamps the commit the package was built from; the log names it,
# and the exit line stays last.
[ -f build.txt ] && head -n 1 build.txt >> run.log
echo "exit $code" >> run.log
sync
exit 0
