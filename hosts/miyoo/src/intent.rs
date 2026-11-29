//! Device buttons become shared intents here. Games and screens never see a button.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Intent {
    FocusUp,
    FocusDown,
    FocusLeft,
    FocusRight,
    Select,
    Confirm,
    Cancel,
    TabPrev,
    TabNext,
    OpenMenu,
}

impl Intent {
    pub fn name(self) -> &'static str {
        match self {
            Intent::FocusUp => "focus_up",
            Intent::FocusDown => "focus_down",
            Intent::FocusLeft => "focus_left",
            Intent::FocusRight => "focus_right",
            Intent::Select => "select",
            Intent::Confirm => "confirm",
            Intent::Cancel => "cancel",
            Intent::TabPrev => "tab_prev",
            Intent::TabNext => "tab_next",
            Intent::OpenMenu => "open_menu",
        }
    }

    pub fn from_name(name: &str) -> Option<Intent> {
        use Intent::*;
        [
            FocusUp, FocusDown, FocusLeft, FocusRight, Select, Confirm, Cancel, TabPrev, TabNext,
            OpenMenu,
        ]
        .into_iter()
        .find(|i| i.name() == name)
    }

    /// Linux key codes as mapped by Onion's `src/common/system/keymap_hw.h`.
    pub fn from_key(code: u16) -> Option<Intent> {
        Some(match code {
            103 => Intent::FocusUp,       // KEY_UP
            108 => Intent::FocusDown,     // KEY_DOWN
            105 => Intent::FocusLeft,     // KEY_LEFT
            106 => Intent::FocusRight,    // KEY_RIGHT
            57 => Intent::Confirm,        // A = KEY_SPACE
            29 => Intent::Cancel,         // B = KEY_LEFTCTRL
            42 => Intent::Select,         // X = KEY_LEFTSHIFT
            97 => Intent::Select,         // SELECT = KEY_RIGHTCTRL
            18 => Intent::TabPrev,        // L1 = KEY_E
            20 => Intent::TabNext,        // R1 = KEY_T
            28 => Intent::OpenMenu,       // START = KEY_ENTER
            1 => Intent::OpenMenu,        // MENU = KEY_ESC
            _ => return None,
        })
    }
}

/// Decodes one Linux `input_event` record and returns the key code of a press.
/// `record` is 16 bytes on 32-bit ARM and 24 bytes on 64-bit hosts.
pub fn pressed_key(record: &[u8]) -> Option<u16> {
    if record.len() < 16 {
        return None;
    }
    let tail = &record[record.len() - 8..];
    let kind = u16::from_ne_bytes([tail[0], tail[1]]);
    let code = u16::from_ne_bytes([tail[2], tail[3]]);
    let value = i32::from_ne_bytes([tail[4], tail[5], tail[6], tail[7]]);
    // EV_KEY is 1; value 1 is a press (0 release, 2 auto-repeat).
    (kind == 1 && value == 1).then_some(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_a_press_and_ignores_release() {
        let mut rec = [0u8; 16];
        rec[8..10].copy_from_slice(&1u16.to_ne_bytes());
        rec[10..12].copy_from_slice(&57u16.to_ne_bytes());
        rec[12..16].copy_from_slice(&1i32.to_ne_bytes());
        assert_eq!(pressed_key(&rec).and_then(Intent::from_key), Some(Intent::Confirm));
        rec[12..16].copy_from_slice(&0i32.to_ne_bytes());
        assert_eq!(pressed_key(&rec), None);
    }

    #[test]
    fn names_round_trip() {
        assert_eq!(Intent::from_name("tab_next"), Some(Intent::TabNext));
        assert_eq!(Intent::from_name("a_button"), None);
    }
}
