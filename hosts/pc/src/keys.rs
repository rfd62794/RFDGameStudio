//! PC keys: the names a profile may use, and presses turned into intents.

use std::collections::{HashMap, HashSet, VecDeque};

use host_core::intent::Intent;
use minifb::Key;

/// Each key under its own name.
macro_rules! keys {
    ($($key:ident)*) => { &[$((stringify!($key), Key::$key)),*] };
}

/// The keys a profile may name.
const NAMES: &[(&str, Key)] = keys!(
    Key0 Key1 Key2 Key3 Key4 Key5 Key6 Key7 Key8 Key9
    A B C D E F G H I J K L M N O P Q R S T U V W X Y Z
    F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12
    Up Down Left Right
    Space Enter Escape Backspace Tab Delete Insert Home End PageUp PageDown
    LeftShift RightShift LeftCtrl RightCtrl LeftAlt RightAlt
    Apostrophe Backquote Backslash Comma Equal LeftBracket Minus Period RightBracket Semicolon Slash
    NumPad0 NumPad1 NumPad2 NumPad3 NumPad4 NumPad5 NumPad6 NumPad7 NumPad8 NumPad9
    NumPadDot NumPadSlash NumPadAsterisk NumPadMinus NumPadPlus NumPadEnter
);

/// The key a profile names, by `minifb`'s name for it.
pub fn named(name: &str) -> Option<Key> {
    NAMES
        .iter()
        .find_map(|&(known, key)| (known == name).then_some(key))
}

/// Key changes in, intents out: one for each press, in the order made. A key held
/// down repeats nothing.
pub struct Presses {
    map: HashMap<Key, Intent>,
    held: HashSet<Key>,
    waiting: VecDeque<Intent>,
}

impl Presses {
    pub fn new(map: HashMap<Key, Intent>) -> Presses {
        Presses {
            map,
            held: HashSet::new(),
            waiting: VecDeque::new(),
        }
    }

    /// A key went down (or the system repeated it), or came up.
    pub fn change(&mut self, key: Key, down: bool) {
        if !down {
            self.held.remove(&key);
        } else if self.held.insert(key) {
            self.waiting.extend(self.map.get(&key));
        }
    }

    /// The window lost the keyboard, so releases may never be reported.
    pub fn release_all(&mut self) {
        self.held.clear();
    }

    /// Whether a key that means `intent` is down.
    pub fn held(&self, intent: Intent) -> bool {
        self.held.iter().any(|key| self.map.get(key) == Some(&intent))
    }

    /// Whether no press is waiting.
    pub fn is_empty(&self) -> bool {
        self.waiting.is_empty()
    }

    /// The oldest press not yet taken.
    pub fn take(&mut self) -> Option<Intent> {
        self.waiting.pop_front()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn presses() -> Presses {
        Presses::new(HashMap::from([
            (Key::Space, Intent::Confirm),
            (Key::LeftShift, Intent::Select),
            (Key::RightCtrl, Intent::Select),
        ]))
    }

    fn taken(presses: &mut Presses) -> Vec<Intent> {
        std::iter::from_fn(|| presses.take()).collect()
    }

    #[test]
    fn the_keys_a_device_sends_have_names() {
        for (name, key) in [
            ("Up", Key::Up),
            ("Down", Key::Down),
            ("Left", Key::Left),
            ("Right", Key::Right),
            ("Space", Key::Space),
            ("LeftCtrl", Key::LeftCtrl),
            ("RightCtrl", Key::RightCtrl),
            ("LeftShift", Key::LeftShift),
            ("E", Key::E),
            ("T", Key::T),
            ("Enter", Key::Enter),
            ("Escape", Key::Escape),
        ] {
            assert_eq!(named(name), Some(key), "{name}");
        }
        assert_eq!(named("space"), None);
        assert_eq!(named("A_Button"), None);
    }

    #[test]
    fn a_held_key_is_one_press() {
        let mut presses = presses();
        for _ in 0..5 {
            presses.change(Key::Space, true);
        }
        assert_eq!(taken(&mut presses), [Intent::Confirm]);
        presses.change(Key::Space, true);
        assert_eq!(taken(&mut presses), [], "still held");
    }

    #[test]
    fn each_new_press_counts_and_they_keep_their_order() {
        let mut presses = presses();
        for (key, down) in [
            (Key::Space, true),
            (Key::Space, false),
            (Key::LeftShift, true),
            (Key::RightCtrl, true),
            (Key::Space, true),
        ] {
            presses.change(key, down);
        }
        assert_eq!(
            taken(&mut presses),
            [Intent::Confirm, Intent::Select, Intent::Select, Intent::Confirm]
        );
    }

    #[test]
    fn a_key_the_profile_does_not_map_says_nothing() {
        let mut presses = presses();
        presses.change(Key::Q, true);
        presses.change(Key::Q, false);
        assert_eq!(taken(&mut presses), []);
    }

    #[test]
    fn a_release_missed_while_away_does_not_swallow_the_next_press() {
        let mut presses = presses();
        presses.change(Key::Space, true);
        presses.release_all();
        presses.change(Key::Space, true);
        assert_eq!(taken(&mut presses), [Intent::Confirm, Intent::Confirm]);
    }
}
