// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
//! WASI adapter over `hosts/core` (ADR-035), step 1: prove the shared native
//! host can run unchanged game content as a WebAssembly module and write the
//! same frames the PC host writes. Live browser input is a later step; the
//! platform methods here exist only because `app::run` asks for them.

use std::path::PathBuf;

use host_core::app::{self, Defaults, Platform};
use host_core::contract::Result;
use host_core::present::{Memory, Screen};
use host_core::runner::Front;

struct Proof;

impl Platform for Proof {
    fn front(&mut self) -> Result<Box<dyn Front>> {
        Err("the step-1 WASI adapter runs headless only".into())
    }

    fn screen(&mut self) -> Result<Box<dyn Screen>> {
        Ok(Box::new(Memory::mini_plus()))
    }
}

fn run(args: impl IntoIterator<Item = String>) -> Result<()> {
    let flags = app::parse(args, &mut |_, _| Ok(false))?;
    let root = flags.root.clone().unwrap_or_else(|| PathBuf::from("/repo"));
    let options = flags.options(Defaults {
        screens: root.join("hosts/miyoo/screens"),
        sprites: root.join("hosts/miyoo/sprites"),
        game: "chimera_scrapyard".to_string(),
        root,
    })?;
    app::run(options, &mut Proof)
}

fn main() {
    if let Err(error) = run(std::env::args().skip(1)) {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
}
