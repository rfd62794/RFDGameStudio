//! The shared intents. Each host turns its own buttons or keys into these; games
//! and screens never see a button.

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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_round_trip() {
        assert_eq!(Intent::from_name("tab_next"), Some(Intent::TabNext));
        assert_eq!(Intent::from_name("a_button"), None);
    }
}
