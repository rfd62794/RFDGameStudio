//! Writing one row of pixels back to front, the half of a 180 degree turn that
//! costs: with the CPU's vector unit where there is one, one pixel at a time
//! anywhere else.

/// Writes `from` into `to` back to front. Only as many pixels as both hold.
pub type Turn = fn(to: &mut [u32], from: &[u32]);

/// One pixel at a time: any machine.
pub fn scalar(to: &mut [u32], from: &[u32]) {
    for (to, from) in to.iter_mut().zip(from.iter().rev()) {
        *to = *from;
    }
}

/// The turn that uses the vector unit, if this machine has one the host knows.
pub fn vector() -> Option<Turn> {
    #[cfg(all(target_arch = "arm", target_os = "linux"))]
    if neon::present() {
        return Some(neon::turn);
    }
    None
}

#[cfg(all(target_arch = "arm", target_os = "linux"))]
mod neon {
    /// The `AT_HWCAP` bit Linux sets on a 32-bit ARM with NEON.
    const HWCAP_NEON: libc::c_ulong = 1 << 12;
    /// Pixels the loop moves at a time: 64 bytes, one cache line.
    const BLOCK: usize = 16;

    pub fn present() -> bool {
        // SAFETY: reads a value the kernel handed the process at its start.
        unsafe { libc::getauxval(libc::AT_HWCAP) & HWCAP_NEON != 0 }
    }

    /// Only handed out by `vector` once `present` has said yes.
    pub fn turn(to: &mut [u32], from: &[u32]) {
        let pixels = to.len().min(from.len());
        let whole = pixels - pixels % BLOCK;
        // As `scalar`: `to` is filled from the end of `from`.
        let from = &from[from.len() - pixels..];
        let (front, tail) = from.split_at(pixels - whole);
        if whole > 0 {
            // SAFETY: the machine has NEON; `to` holds at least `whole` pixels
            // and `tail` exactly that many, in memory that does not overlap.
            unsafe { blocks(to.as_mut_ptr(), tail.as_ptr().add(whole), whole / BLOCK) };
        }
        super::scalar(&mut to[whole..pixels], front);
    }

    /// Writes the `count` blocks that end at `end` to `to`, back to front.
    /// Element-sized loads and stores, so a pixel boundary is alignment enough,
    /// in the framebuffer too.
    ///
    /// # Safety
    ///
    /// NEON must be present, `count` at least 1, `count * BLOCK` pixels must be
    /// readable before `end` and writable from `to`, without overlap.
    unsafe fn blocks(to: *mut u32, end: *const u32, count: usize) {
        std::arch::asm!(
            ".fpu neon",
            "2:",
            "pld [{from}, #-192]",
            // The upper 8 pixels of the block, then the lower 8.
            "vld1.32 {{d0, d1, d2, d3}}, [{from}], {step}",
            "vld1.32 {{d4, d5, d6, d7}}, [{from}], {step}",
            // Swap the two pixels of each register, then the registers.
            "vrev64.32 q0, q0",
            "vrev64.32 q1, q1",
            "vrev64.32 q2, q2",
            "vrev64.32 q3, q3",
            "vswp d0, d3",
            "vswp d1, d2",
            "vswp d4, d7",
            "vswp d5, d6",
            "vst1.32 {{d0, d1, d2, d3}}, [{to}]!",
            "vst1.32 {{d4, d5, d6, d7}}, [{to}]!",
            "subs {count}, {count}, #1",
            "bne 2b",
            // Back to what the rest of the build assembles for.
            ".fpu vfpv3-d16",
            from = inout(reg) end.sub(8) => _,
            to = inout(reg) to => _,
            count = inout(reg) count => _,
            step = in(reg) -32isize,
            out("d0") _, out("d1") _, out("d2") _, out("d3") _,
            out("d4") _, out("d5") _, out("d6") _, out("d7") _,
            options(nostack),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every length around the vector loop's block, starting on and off a
    /// 16-byte boundary, with nothing written outside the row.
    fn turns_rows_round(turn: Turn) {
        // Every pixel differs, in all four bytes.
        let source: Vec<u32> = (1..=700u32).map(|i| i.wrapping_mul(0x0101_0101)).collect();
        for length in (0..=67).chain([639, 640]) {
            for (from_at, to_at) in [(0, 0), (1, 0), (0, 1), (3, 2), (2, 3)] {
                let from = &source[from_at..from_at + length];
                let mut to = vec![u32::MAX; to_at + length + 5];
                turn(&mut to[to_at..to_at + length], from);
                let mut expected = vec![u32::MAX; to.len()];
                for (i, pixel) in from.iter().rev().enumerate() {
                    expected[to_at + i] = *pixel;
                }
                assert_eq!(to, expected, "length {length} at {from_at}, {to_at}");
            }
        }
    }

    #[test]
    fn the_plain_turn_reverses_a_row() {
        turns_rows_round(scalar);
    }

    #[test]
    fn the_vector_turn_matches_the_plain_one() {
        // On a PC there is none; the build also runs this for the device's CPU.
        match vector() {
            Some(turn) => turns_rows_round(turn),
            None => assert_ne!(std::env::consts::ARCH, "arm", "this ARM reports no NEON"),
        }
    }

    #[test]
    fn rows_of_unequal_length_are_turned_the_same_way_by_both() {
        let from: Vec<u32> = (1..=50).collect();
        for turn in [Some(scalar as Turn), vector()].into_iter().flatten() {
            let mut short = [0; 20];
            turn(&mut short, &from);
            assert_eq!((short[0], short[19]), (50, 31));
            let mut long = [0; 60];
            turn(&mut long, &from);
            assert_eq!((long[0], long[49], long[50]), (50, 1, 0));
        }
    }
}
