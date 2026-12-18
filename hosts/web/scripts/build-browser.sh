#!/usr/bin/env bash
# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
# Builds both WASI modules in the pinned container and copies them to
# hosts/web/out/ (git-ignored): web-host.wasm (step-1 proof command) and
# web-host-browser.wasm (step-2 page). Run from anywhere in the repository.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
tag="${RFD_WEB_IMAGE:-rfdstudio-web-harness}"
docker build -f "$here/Dockerfile" -t "$tag" "$here/.."
mkdir -p "$here/out"
for f in web-host web-host-browser; do
  docker run --rm --entrypoint cat "$tag" "/opt/rfd-web/$f.wasm" > "$here/out/$f.wasm"
done
ls -l "$here/out"
