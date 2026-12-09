# Cross-builds a statically linked ARMv7 hard-float binary for the Miyoo Mini
# Plus, so the device's own C library version does not matter.
# rust:1.95.0-slim-bookworm, linux/amd64, pinned by digest.
FROM rust@sha256:6f9e63259f12e1e599296f5ecfed2bae46de4af0ee0525dd8b89c046e236d5c5

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      gcc libc6-dev gcc-arm-linux-gnueabihf libc6-dev-armhf-cross file qemu-user \
 && rm -rf /var/lib/apt/lists/*

RUN rustup target add armv7-unknown-linux-gnueabihf \
 && rustup component add clippy

ENV CARGO_TARGET_ARMV7_UNKNOWN_LINUX_GNUEABIHF_LINKER=arm-linux-gnueabihf-gcc \
    CC_armv7_unknown_linux_gnueabihf=arm-linux-gnueabihf-gcc \
    AR_armv7_unknown_linux_gnueabihf=arm-linux-gnueabihf-ar \
    CARGO_TARGET_ARMV7_UNKNOWN_LINUX_GNUEABIHF_RUNNER="qemu-arm -cpu cortex-a7" \
    CARGO_TARGET_ARMV7_UNKNOWN_LINUX_GNUEABIHF_RUSTFLAGS="-C target-feature=+crt-static -C target-cpu=cortex-a7"

WORKDIR /repo/hosts/miyoo
