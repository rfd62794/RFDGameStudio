//! Which games a host can run: those with rules in the repository and a screen
//! script for the host.

use std::fs;
use std::path::Path;

/// The ids of the runnable games, in order.
pub fn runnable(root: &Path, screens: &Path) -> Vec<String> {
    let mut games: Vec<String> = fs::read_dir(screens)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let path = entry.ok()?.path();
            let lua = path.extension().is_some_and(|e| e == "lua");
            let id = path.file_stem()?.to_str()?.to_string();
            let rules = root.join("games").join(&id).join("data.yaml");
            (lua && rules.is_file()).then_some(id)
        })
        .collect();
    games.sort();
    games
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;

    #[test]
    fn a_game_needs_both_its_files_and_a_screen_script() {
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target/test-games");
        let _ = fs::remove_dir_all(&dir);
        let screens = dir.join("screens");
        fs::create_dir_all(&screens).unwrap();
        for game in ["beta", "alpha", "no_screen"] {
            fs::create_dir_all(dir.join("games").join(game)).unwrap();
            fs::write(dir.join("games").join(game).join("data.yaml"), "game: {}").unwrap();
        }
        for screen in ["beta.lua", "alpha.lua", "no_game.lua", "notes.txt"] {
            fs::write(screens.join(screen), "").unwrap();
        }
        assert_eq!(runnable(&dir, &screens), ["alpha", "beta"]);
        assert!(runnable(&dir, &dir.join("missing")).is_empty());
    }
}
