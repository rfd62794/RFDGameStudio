//! The platform-neutral runtime of the native hosts (ADR-025): the game
//! contract, reload, layout, drawing, and copying frames into memory shaped
//! like a framebuffer. Nothing here knows a device, a window or a game.

pub mod app;
mod battle;
pub mod battle_art;
pub mod battle_fallback;
pub mod battle_view;
pub mod bench;
pub mod contract;
pub mod harness;
pub mod host;
pub mod intent;
pub mod layout;
pub mod present;
pub mod render;
pub mod runner;
mod shots;
pub mod sprites;
pub mod turn;

#[cfg(test)]
mod battle_view_tests;
#[cfg(test)]
mod skin_tests;
