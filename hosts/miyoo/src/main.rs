//! Miyoo Mini Plus host.
//!
//!   miyoo-host --root DIR --screens DIR [--game ID] [--seed N] [--harness FILE]
//!
//! The flags are those every native host takes (see `host_core::app`). Where no
//! flag says otherwise the content is read from `content/` and the game is
//! Chimera Wilds. Live, it plays on the framebuffer and the buttons, where only
//! a harness file's seed applies; `--bench` without `--headless` draws through
//! the framebuffer. Both need the device; on a PC use `--headless`, or the PC
//! host for a window.

#[cfg(target_os = "linux")]
mod device;
#[cfg(any(target_os = "linux", test))]
mod keys;

use host_core::app::{self, Defaults, Platform};
use host_core::contract::Result;
use host_core::present::Screen;
use host_core::runner::Front;

struct Miyoo;

#[cfg(target_os = "linux")]
impl Platform for Miyoo {
    fn front(&mut self) -> Result<Box<dyn Front>> {
        Ok(Box::new(device::Device::open()?))
    }

    fn screen(&mut self) -> Result<Box<dyn Screen>> {
        Ok(Box::new(device::Framebuffer::open()?))
    }
}

#[cfg(not(target_os = "linux"))]
const NO_DEVICE: &str = "device mode needs Linux; use --headless";

#[cfg(not(target_os = "linux"))]
impl Platform for Miyoo {
    fn front(&mut self) -> Result<Box<dyn Front>> {
        Err(NO_DEVICE.into())
    }

    fn screen(&mut self) -> Result<Box<dyn Screen>> {
        Err(NO_DEVICE.into())
    }
}

fn run() -> Result<()> {
    let flags = app::parse(std::env::args().skip(1), &mut |_, _| Ok(false))?;
    let options = flags.options(Defaults {
        root: "content".into(),
        screens: "content/screens".into(),
        sprites: "content/sprites".into(),
        game: "chimera_wilds".into(),
    })?;
    app::run(options, &mut Miyoo)
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}
