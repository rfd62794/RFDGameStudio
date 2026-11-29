// A `--root` for Chimera Scrapyard while only the STAND-IN rules exist: the
// repository's engine beside the fixture's game. Included by the tests that need
// it. When `games/chimera_scrapyard` provides the battle interface, they take
// the repository root instead and this file and the fixture go.

use std::fs;
use std::path::{Path, PathBuf};

fn copy(from: &Path, to: &Path) {
    fs::create_dir_all(to).expect("folder");
    for entry in fs::read_dir(from).expect("source folder") {
        let path = entry.expect("entry").path();
        let target = to.join(path.file_name().expect("name"));
        if path.is_dir() {
            copy(&path, &target);
        } else {
            fs::copy(&path, &target).expect("file copied");
        }
    }
}

/// Builds the root in `dir`, which must be this caller's own.
pub fn standin_root(dir: &Path) -> PathBuf {
    let host = Path::new(env!("CARGO_MANIFEST_DIR"));
    if dir.exists() {
        fs::remove_dir_all(dir).expect("old root removed");
    }
    for part in ["engine/primitives", "engine/systems"] {
        copy(&host.join("../..").join(part), &dir.join(part));
    }
    copy(&host.join("tests/fixtures/scrapyard_standin/games"), &dir.join("games"));
    dir.to_path_buf()
}
