# Miyoo Mini Plus host

Status: written, never built or run. See `docs/directives/Miyoo_Host_Phase1_Directive.md`.

```
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
powershell -File hosts/miyoo/scripts/deploy.ps1 -DeviceHost <ip> -User <user>
powershell -File hosts/miyoo/scripts/deploy.ps1 -DeviceHost <ip> -User <user> -Log
```

Buttons: d-pad moves focus, A confirms, B cancels, START or MENU opens the quit menu.
