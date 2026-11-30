//! PC host: the native games in a window on Windows, standing in for the device a
//! profile describes.
//!
//!   pc-host --list [--root DIR]
//!   pc-host --game ID [--root DIR] [--profile NAME|FILE.yaml] [--scale N] [--frame-delay-ms N]
//!
//! and every flag of `host_core::app`. `--root` is the repository (the current
//! folder when not given). The profile names the screen and sprite folders, the
//! keys, the scale and the frame delay. `--dev` watches `hosts/pc/out/reload`.

mod desktop;
mod games;
mod keys;
mod profile;
mod window;

use std::collections::HashMap;
use std::ops::RangeInclusive;
use std::path::PathBuf;
use std::time::Duration;

use host_core::app::{self, Defaults, Platform};
use host_core::contract::Result;
use host_core::intent::Intent;
use host_core::present::{Memory, Screen};
use host_core::runner::Front;
use minifb::Key;

use crate::desktop::Desktop;
use crate::keys::Presses;
use crate::window::Windowed;

/// The dev reload marker, from the repository root, in a folder git ignores.
const MARKER: &str = "hosts/pc/out/reload";

/// Which PC key is which button, for the window's title: the screens name the
/// device's buttons, which a keyboard does not have. The first key by name where
/// a button has several.
fn key_hints(keys: &HashMap<Key, Intent>) -> String {
    [
        ("A", Intent::Confirm),
        ("B", Intent::Cancel),
        ("menu", Intent::OpenMenu),
        ("start", Intent::Start),
    ]
        .into_iter()
        .filter_map(|(button, intent)| {
            let first = keys
                .iter()
                .filter(|(_, sent)| **sent == intent)
                .map(|(key, _)| format!("{key:?}"))
                .min()?;
            Some(format!("{button}: {first}"))
        })
        .collect::<Vec<_>>()
        .join(", ")
}

/// The flags only this host has.
#[derive(Default)]
struct Own {
    list: bool,
    profile: Option<String>,
    scale: Option<usize>,
    delay_ms: Option<u64>,
}

fn number<T>(flag: &str, text: &str, allowed: RangeInclusive<T>) -> Result<T>
where
    T: std::str::FromStr + PartialOrd + std::fmt::Display,
{
    text.parse()
        .ok()
        .filter(|n| allowed.contains(n))
        .ok_or_else(|| {
            format!(
                "{flag} must be a whole number from {} to {}",
                allowed.start(),
                allowed.end()
            )
            .into()
        })
}

impl Own {
    fn take(&mut self, flag: &str, rest: &mut dyn Iterator<Item = String>) -> Result<bool> {
        match flag {
            "--list" => self.list = true,
            "--profile" => self.profile = Some(app::value(flag, rest)?),
            "--scale" => {
                self.scale = Some(number(flag, &app::value(flag, rest)?, profile::SCALES)?);
            }
            "--frame-delay-ms" => {
                self.delay_ms = Some(number(flag, &app::value(flag, rest)?, profile::DELAYS)?);
            }
            _ => return Ok(false),
        }
        Ok(true)
    }
}

struct Pc {
    title: String,
    scale: usize,
    delay: Duration,
    keys: HashMap<Key, Intent>,
}

impl Platform for Pc {
    fn front(&mut self) -> Result<Box<dyn Front>> {
        let window = Desktop::open(&self.title, self.scale)?;
        let presses = Presses::new(self.keys.clone());
        Ok(Box::new(Windowed::new(window, presses, self.scale, self.delay)))
    }

    /// A PC has no screen of the device's kind: a bench draws through memory.
    fn screen(&mut self) -> Result<Box<dyn Screen>> {
        Ok(Box::new(Memory::mini_plus()))
    }
}

fn run(args: impl IntoIterator<Item = String>) -> Result<()> {
    let mut own = Own::default();
    let flags = app::parse(args, &mut |flag, rest| own.take(flag, rest))?;
    let root = flags.root.clone().unwrap_or_else(|| PathBuf::from("."));
    let wanted = own.profile.as_deref().unwrap_or(profile::DEFAULT);
    let device = profile::load(&profile::path(&root, wanted))?;
    let screens = flags
        .screens
        .clone()
        .unwrap_or_else(|| root.join(&device.screens));

    let runnable = games::runnable(&root, &screens);
    if own.list {
        for game in runnable {
            println!("{game}");
        }
        return Ok(());
    }
    let listed = if runnable.is_empty() {
        "none (is --root the repository?)".to_string()
    } else {
        runnable.join(", ")
    };
    let Some(game) = flags.game.clone() else {
        return Err(format!("name a game with --game ID. Runnable: {listed}").into());
    };
    if !runnable.contains(&game) {
        return Err(format!(
            "{game} cannot run: it needs games/{game}/data.yaml and {}. Runnable: {listed}",
            screens.join(format!("{game}.lua")).display()
        )
        .into());
    }

    let scale = own.scale.unwrap_or(device.scale);
    let delay_ms = own.delay_ms.unwrap_or(device.frame_delay_ms);
    println!(
        "profile {} scale {scale} frame_delay_ms {delay_ms}",
        device.name
    );
    let mut flags = flags;
    // Real play keeps the saved texts in the machine's own app-data place; a
    // headless run or a bench writes nothing unless --saves says where.
    if flags.saves.is_none() && !flags.headless && flags.bench.is_none() {
        flags.saves = Some(local_saves());
    }
    let mut options = flags.options(Defaults {
        screens,
        sprites: root.join(&device.sprites),
        game: game.clone(),
        root: root.clone(),
    })?;
    options.marker = Some(root.join(MARKER));
    let mut pc = Pc {
        title: format!(
            "{game} - {} on PC - {}",
            device.name,
            key_hints(&device.keys)
        ),
        scale,
        delay: Duration::from_millis(delay_ms),
        keys: device.keys,
    };
    app::run(options, &mut pc)
}

/// Where a PC's saved texts live when no `--saves` flag says otherwise: the
/// platform's own app-data place for the studio.
fn local_saves() -> PathBuf {
    #[cfg(target_os = "windows")]
    if let Some(appdata) = std::env::var_os("APPDATA") {
        return PathBuf::from(appdata).join("RFDStudio").join("Saves");
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(data) = std::env::var_os("XDG_DATA_HOME") {
            return PathBuf::from(data).join("rfd-studio").join("saves");
        }
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home).join(".local/share/rfd-studio/saves");
        }
    }
    #[cfg(target_os = "macos")]
    if let Some(home) = std::env::var_os("HOME") {
        return PathBuf::from(home).join("Library/Application Support/RFDStudio/Saves");
    }
    PathBuf::from("saves")
}

fn main() {
    if let Err(e) = run(std::env::args().skip(1)) {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_title_names_the_key_for_each_button() {
        let keys = HashMap::from([
            (Key::Space, Intent::Confirm),
            (Key::LeftCtrl, Intent::Cancel),
            (Key::Escape, Intent::OpenMenu),
            (Key::Enter, Intent::OpenMenu),
        ]);
        assert_eq!(key_hints(&keys), "A: Space, B: LeftCtrl, menu: Enter");
        assert_eq!(key_hints(&HashMap::new()), "");
    }
}
