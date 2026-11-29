# Miyoo Mini Plus host

Runs `games/chimera_wilds` on a Miyoo Mini Plus. The software builds, passes its tests on the PC and produces a static ARM binary. It has **not** been run on the device yet, so the device is "expected", not "supported". See `docs/directives/Miyoo_Host_Phase1_Directive.md`.

Target: model MY354 on stock firmware 202306282128. SSH, SFTP and Onion are not needed.

## Build

Needs Docker. From the repository root:

```
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
```

The app folder is written to `hosts/miyoo/out/App/RFDStudio/`.

## Install

Copy that folder to `/mnt/SDCARD/App/RFDStudio/` on the device, with a card reader or a device tool of your choice. Device tooling is not part of this repository. If `RFD Studio` is not listed under Apps afterwards, restart the device.

Security: stock firmware runs a telnet service that gives a **root shell with no password**. If you transfer files over the network, keep the device's Wi-Fi off the rest of the time, never use a shared or public network, and never write the device address into a file in this repository.

## In the app

D-pad moves focus, A confirms, B cancels, START or MENU opens the quit menu.

`launch.sh` always returns 0 to the stock menu. The app's real exit code is the last line of `run.log`.
