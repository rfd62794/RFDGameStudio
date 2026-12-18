// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
//! Links the browser adapter as a WASI reactor and exports the calls the page
//! makes. The step-1 `web-host` command binary is left exactly as it was.

const EXPORTS: &[&str] = &[
    "web_start",
    "web_refresh",
    "web_reveal",
    "web_draw",
    "web_apply",
    "web_wants_tick",
    "web_wants_hold",
    "web_tick",
    "web_poll",
    "web_is_dev",
    "web_timing",
    "web_error_ptr",
    "web_error_len",
];

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("wasi") {
        return;
    }
    let bin = "web-host-browser";
    println!("cargo:rustc-link-arg-bin={bin}=-mexec-model=reactor");
    for name in EXPORTS {
        println!("cargo:rustc-link-arg-bin={bin}=-Wl,--export={name}");
    }
}
