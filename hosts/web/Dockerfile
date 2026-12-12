# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
# Pinned inputs for the step-1 proof (ADR-035): the exact base-image digest,
# Rust 1.90.0, WASI SDK 34.0 and Node 24.22.3. Build from the repository root:
#   docker build -f hosts/web/Dockerfile -t rfdstudio-web-harness hosts
FROM rust:1.90.0-bookworm@sha256:3914072ca0c3b8aad871db9169a651ccfce30cf58303e5d6f2db16d1d8a7e58f

ARG WASI_SDK_VERSION=34
ARG WASI_SDK_ARCHIVE=wasi-sdk-34.0-x86_64-linux.tar.gz
ARG WASI_SDK_SHA256=b761e3a0721dbae9c09a0059e5fdb2bf917d1b4a8a7b430fb3b5aafb0984b2c4
ARG BINARYEN_VERSION=version_134.a
ARG BINARYEN_SHA256=1d36402f83ccef82f7d53ed5cc4a1f55b73b4e9e141e469397cdcdc33d46f6dd
ARG NODE_VERSION=v24.22.3
ARG NODE_ARCHIVE=node-v24.22.3-linux-x64.tar.xz
ARG NODE_SHA256=4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb

SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]

RUN command -v curl >/dev/null && command -v xz >/dev/null && command -v sha256sum >/dev/null

RUN curl -fL "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-${WASI_SDK_VERSION}/${WASI_SDK_ARCHIVE}" -o /tmp/wasi-sdk.tar.gz \
    && echo "${WASI_SDK_SHA256}  /tmp/wasi-sdk.tar.gz" | sha256sum -c - \
    && tar -xzf /tmp/wasi-sdk.tar.gz -C /opt \
    && rm /tmp/wasi-sdk.tar.gz

RUN curl -fL "https://nodejs.org/dist/${NODE_VERSION}/${NODE_ARCHIVE}" -o /tmp/node.tar.xz \
    && echo "${NODE_SHA256}  /tmp/node.tar.xz" | sha256sum -c - \
    && mkdir -p /opt/node \
    && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 \
    && ln -sf /opt/node/bin/node /usr/local/bin/node \
    && rm /tmp/node.tar.xz

# Binaryen's wasm-opt rewrites the browser module's legacy exception
# instructions (Rust's) to the new exnref form the WASI SDK's libraries use:
# browsers refuse a module that mixes the two; Node accepts it.
RUN curl -fL "https://github.com/WebAssembly/binaryen/releases/download/${BINARYEN_VERSION}/binaryen-${BINARYEN_VERSION}-x86_64-linux.tar.gz" -o /tmp/binaryen.tar.gz \
    && echo "${BINARYEN_SHA256}  /tmp/binaryen.tar.gz" | sha256sum -c - \
    && mkdir -p /opt/binaryen \
    && tar -xzf /tmp/binaryen.tar.gz -C /opt/binaryen --strip-components=1 \
    && rm /tmp/binaryen.tar.gz

ENV WASI_SDK_PATH=/opt/wasi-sdk-34.0-x86_64-linux
RUN rustup target add wasm32-wasip1

WORKDIR /src
COPY core /src/core
COPY pc /src/pc
COPY web /src/web
COPY web/scripts /opt/rfd-web/

# The same choices as mlua's tests/wasm/setup.sh for wasm32-wasip1: the SDK's
# clang/ar, its exception-enabled sysroot libraries, and no self-contained Rust
# linker copy. Lua's setjmp/longjmp path needs the WASI exception ABI.
ENV CC_wasm32_wasip1=/opt/wasi-sdk-34.0-x86_64-linux/bin/clang \
    CXX_wasm32_wasip1=/opt/wasi-sdk-34.0-x86_64-linux/bin/clang++ \
    AR_wasm32_wasip1=/opt/wasi-sdk-34.0-x86_64-linux/bin/llvm-ar \
    CXXSTDLIB_wasm32_wasip1=c++ \
    CARGO_TARGET_WASM32_WASIP1_LINKER=/opt/wasi-sdk-34.0-x86_64-linux/bin/clang \
    CARGO_TARGET_WASM32_WASIP1_RUSTFLAGS="-Lnative=/opt/wasi-sdk-34.0-x86_64-linux/share/wasi-sysroot/lib/wasm32-wasip1/eh -Lnative=/opt/wasi-sdk-34.0-x86_64-linux/share/wasi-sysroot/lib/wasm32-wasip1 -lstatic=c++abi -lstatic=unwind -lstatic=wasi-emulated-process-clocks -Clink-self-contained=no -Ctarget-feature=+exception-handling"

# The PC host is Windows-first: on Linux its minifb dependency requires one
# window-system feature even though this proof only uses the headless path.
# Patch a container-local copy (never hosts/pc itself) to select x11, then use
# the lockfile generated for exactly that copy so the oracle is reproducible.
RUN cp -r /src/pc /src/pc-linux \
    && sed -i 's/default-features = false/default-features = false, features = ["x11"]/' /src/pc-linux/Cargo.toml \
    && cp /src/web/pc-linux.Cargo.lock /src/pc-linux/Cargo.lock \
    && cargo build --release --locked --target wasm32-wasip1 --manifest-path /src/web/Cargo.toml \
    && cargo build --release --locked --manifest-path /src/pc-linux/Cargo.toml \
    && cp /src/web/target/wasm32-wasip1/release/web-host.wasm /opt/rfd-web/web-host.wasm \
    && /opt/binaryen/bin/wasm-opt --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-multivalue --enable-reference-types --translate-to-exnref /src/web/target/wasm32-wasip1/release/web-host-browser.wasm -o /opt/rfd-web/web-host-browser.wasm \
    && cp /src/pc-linux/target/release/pc-host /opt/rfd-web/pc-host \
    && rm -rf /src/web/target /src/pc/target /src/pc-linux/target

ENTRYPOINT ["node", "/opt/rfd-web/prove.js"]
CMD ["7", "confirm,confirm"]
