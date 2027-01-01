# Shipping a build to the Miyoo

One command takes a commit to an app folder that is tested, stamped with its commit, staged in the archive and, only when asked, installed on the Miyoo Mini Plus.

```
powershell -File hosts/miyoo/scripts/ship.ps1 -DryRun                         # plan + preflight, builds nothing
powershell -File hosts/miyoo/scripts/ship.ps1 -Ref origin/main -Label main    # build, test, stage
powershell -File hosts/miyoo/scripts/ship.ps1 -Ref pr/366 -Label gallery      # a pull request's head
powershell -File hosts/miyoo/scripts/ship.ps1 -Ref origin/main -Install       # + look at the device (read only)
powershell -File hosts/miyoo/scripts/ship.ps1 -Ref origin/main -Install -Apply  # + back up and push
```

`build.ps1` is unchanged and still works on its own; `ship.ps1` only calls it.

## The flow before ship.ps1 (still valid)

1. `build.ps1 -Test -Package [-Game <id>] [-PackageRoot <dir>]` in a checkout of the commit, with Docker running: the sprite gate (`approval.rs`), core and host tests (golden frames at 640x480 included), the frame copy built for the device's CPU under qemu, clippy for PC and ARM, a static ARMv7 binary, and the app folder.
2. Copy the folder by hand to `%USERPROFILE%\Archive\<date>\miyoo-<name>-<sha>\RFDStudio`.
3. Copy the last `install-<name>.ps1` beside it and edit the package path and backup names in it.
4. Run it without `-Apply` to look, then with `-Apply`: over the device's telnet shell (RFD_Device_Deck `miyoo/MiyooDevice.psm1`), it refuses while the game runs, backs up `/mnt/SDCARD/App/RFDStudio` and `/mnt/SDCARD/Saves/RFDStudio` to `/mnt/SDCARD/rfd-backup/` with an md5 check of each copy, then sends each file over `nc` and checks its md5 (unchanged files are skipped).
5. Or a card reader: copy the folder to `/mnt/SDCARD/App/RFDStudio/`.

## What ship.ps1 does

| Step | Detail |
|---|---|
| Resolve | `-Ref` is any commit (`HEAD`, `origin/main`, a sha) or `pr/<n>`. HEAD with uncommitted changes is refused unless `-AllowDirty` (the stamp then says `-dirty`). |
| Preflight | Docker running; with `-Install`, the Device Deck installer and the device address are present. `-DryRun` stops here and prints the plan. |
| Build | A commit other than HEAD is built in one reused worktree (`%TEMP%\rfd-miyoo-ship`), so your checkout is untouched and cargo stays warm. Runs that commit's own `build.ps1 -Test -Package -PackageRoot out/ship`. `-SkipTests` keeps only the sprite gate and the build. |
| Stamp | `build.txt` (first line: `build <sha8> game <id> tests passed|skipped dev yes|no`, then commit, ref, subject, time) and `MANIFEST.md5` (`md5sum -c` format) go into the package. `launch.sh` writes the build line into `run.log` before the exit line, so device logs name their commit. |
| Stage | `<ArchiveRoot>\<yyyy-MM-dd>\miyoo-<label>-<sha8>\RFDStudio`, with an `install.ps1` beside it (look only; `-Apply` to push). |
| Install | Only with `-Install`: RFD_Device_Deck `miyoo/install-app.ps1`. Without `-Apply` it only looks. With `-Apply` it backs up, pushes, and checks `build.txt` on the card. |

## Settings

| Variable | Default | Use |
|---|---|---|
| `RFD_MIYOO_ARCHIVE` | `%USERPROFILE%\Archive` | Where staged folders go |
| `RFD_DEVICE_DECK` | `C:\Github\RFD_Device_Deck` | The private device tools checkout |
| `MIYOO_HOST` | | The device address (never written to a file in a repository) |
| `MIYOO_HOST_FILE` | | A file outside any repository whose first line is the address |

## Checklist

Before:
- [ ] Docker Desktop is running.
- [ ] The commit is reviewed (or the build is labelled as a preview).
- [ ] `ship.ps1 -DryRun` says `preflight ok`.

Build and stage:
- [ ] `ship.ps1 -Ref <ref> -Label <name>` ends with `== shipped <sha>` and every line `[x]`.
- [ ] Any golden frame change in the commit was looked at before it merged.

Install (only when the owner says to ship to the device):
- [ ] The Miyoo is on, on the home Wi-Fi, the game closed, battery above 25 %.
- [ ] `-Install` (look): free space, installed build and save files make sense.
- [ ] `-Install -Apply`: `backup verified` for the app and the saves, `push ok`, `install ok`.
- [ ] Start the game; `run.log` ends with the build line and `exit 0`.
- [ ] Wi-Fi off on the device afterwards (its telnet shell has no password).

Undo:
- `install-app.ps1 -ListBackups`, then `install-app.ps1 -Restore RFDStudio-before-<label>-<stamp> -Apply` (saves are not touched; their backup sits beside it).
- Card reader: copy the backup folder over `/mnt/SDCARD/App/RFDStudio/`.

On Linux or macOS, run it with PowerShell 7 (`pwsh`) instead of `powershell`; the ship tests (`tests/test_miyoo_ship.py`) run on either and fail, not skip, if neither is installed.
