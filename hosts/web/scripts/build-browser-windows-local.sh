#!/usr/bin/env bash
# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
# Windows fallback for build-browser.sh when Docker cannot start because WSL2 or
# Hyper-V is unavailable. Uses the same pinned inputs as the Dockerfile (Rust
# 1.90.0, WASI SDK 34.0, Binaryen 134.a), cached under the user's LocalAppData.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v cygpath >/dev/null || [ -z "${LOCALAPPDATA:-}" ]; then
  echo "build-browser-windows-local.sh needs Git Bash on Windows (cygpath and LOCALAPPDATA)" >&2
  exit 2
fi
cache="${RFD_WASM_CACHE:-$(cygpath -u "$LOCALAPPDATA")/RfdWasm}"
downloads="$cache/downloads"
sdk="$cache/wasi-sdk"
binaryen="$cache/binaryen"
mkdir -p "$downloads" "$sdk" "$binaryen"

wasi_archive=wasi-sdk-34.0-x86_64-windows.tar.gz
wasi_sha=cccb5c323a9b34f0349a9b09e8804a0a7632c68c3310f4b5f437ed57d7e71d8f
if [ ! -x "$sdk/bin/clang.exe" ]; then
  if [ ! -f "$downloads/$wasi_archive" ]; then
    curl -fL "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-34/$wasi_archive" -o "$downloads/$wasi_archive"
  fi
  echo "$wasi_sha  $wasi_archive" | (cd "$downloads" && sha256sum -c -)
  tar -xzf "$downloads/$wasi_archive" -C "$sdk" --strip-components=1
fi

binaryen_archive=binaryen-version_134.a-x86_64-windows.tar.gz
binaryen_sha=ef0abc38c2ff255e767709ee8796597bfb728f3eb5715eed9041b6398ac7ed16
if [ ! -x "$binaryen/bin/wasm-opt.exe" ]; then
  if [ ! -f "$downloads/$binaryen_archive" ]; then
    curl -fL "https://github.com/WebAssembly/binaryen/releases/download/version_134.a/$binaryen_archive" -o "$downloads/$binaryen_archive"
  fi
  echo "$binaryen_sha  $binaryen_archive" | (cd "$downloads" && sha256sum -c -)
  tar -xzf "$downloads/$binaryen_archive" -C "$binaryen" --strip-components=1
fi

if ! rustup +1.90.0 target list --installed 2>/dev/null | grep -qx wasm32-wasip1; then
  rustup toolchain install 1.90.0 --target wasm32-wasip1
fi

sdk_win="$(cygpath -m "$sdk")"
export CC_wasm32_wasip1="$sdk_win/bin/clang.exe"
export CXX_wasm32_wasip1="$sdk_win/bin/clang++.exe"
export AR_wasm32_wasip1="$sdk_win/bin/llvm-ar.exe"
export CXXSTDLIB_wasm32_wasip1=c++
export CARGO_TARGET_WASM32_WASIP1_LINKER="$sdk_win/bin/clang.exe"
export CARGO_TARGET_WASM32_WASIP1_RUSTFLAGS="-Lnative=$sdk_win/share/wasi-sysroot/lib/wasm32-wasip1/eh -Lnative=$sdk_win/share/wasi-sysroot/lib/wasm32-wasip1 -lstatic=c++abi -lstatic=unwind -lstatic=wasi-emulated-process-clocks -Clink-self-contained=no -Ctarget-feature=+exception-handling"

mkdir -p "$here/out"
cargo +1.90.0 build --release --locked --target wasm32-wasip1 --manifest-path "$here/Cargo.toml"
cp "$here/target/wasm32-wasip1/release/web-host.wasm" "$here/out/web-host.wasm"
"$(cygpath -m "$binaryen")/bin/wasm-opt.exe" --enable-exception-handling --enable-bulk-memory \
  --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-multivalue \
  --enable-reference-types --translate-to-exnref \
  "$here/target/wasm32-wasip1/release/web-host-browser.wasm" -o "$here/out/web-host-browser.wasm"
ls -l "$here/out/web-host.wasm" "$here/out/web-host-browser.wasm"
