//! `--bench N`: draws N frames as fast as it can, once for each way of
//! presenting, and reports frames a second and the time of each stage.
//!
//! A `moving` run bobs the figures by a few pixels each frame, as an effect
//! would; a `still` run draws the same frame again.

use std::io;
use std::sync::mpsc;
use std::thread;
use std::time::Instant;

use crate::contract::View;
use crate::layout;
use crate::present::{Method, Screen, Times};
use crate::render::Canvas;
use crate::sprites::Sprites;

/// How far a moving figure bobs, in pixels.
const BOB: usize = 3;

/// The sum and the worst of one stage.
#[derive(Default, Clone, Copy)]
struct Stage {
    total: u128,
    max: u128,
}

impl Stage {
    fn add(&mut self, us: u128) {
        self.total += us;
        self.max = self.max.max(us);
    }
}

#[derive(Default)]
struct Run {
    draw: Stage,
    copy: Stage,
    pan: Stage,
}

impl Run {
    fn shown(&mut self, times: Times) {
        self.copy.add(times.copy_us);
        self.pan.add(times.pan_us);
    }

    fn line(&self, name: &str, frames: u32, elapsed_us: u128) -> String {
        let n = u128::from(frames);
        let fps = f64::from(frames) * 1_000_000.0 / elapsed_us.max(1) as f64;
        let stage = |s: Stage| format!("{}/{}", s.total / n, s.max);
        format!(
            "bench {name} fps {fps:.1} draw_us {} copy_us {} pan_us {}",
            stage(self.draw),
            stage(self.copy),
            stage(self.pan)
        )
    }
}

fn draw(canvas: &mut Canvas, view: &View, sprites: &Sprites, frame: u32, moving: bool) {
    let mut plan = layout::plan(view, sprites, None);
    if moving {
        // Down and back, one pixel a frame.
        let step = frame as usize % (2 * BOB);
        let drop = step.min(2 * BOB - step);
        for staged in &mut plan.figures {
            staged.at.1 += drop;
        }
    }
    canvas.draw(&plan, None);
}

/// Draw, then present, on one core.
fn serial(
    screen: &mut dyn Screen,
    view: &View,
    sprites: &Sprites,
    frames: u32,
    moving: bool,
) -> io::Result<(Run, u128)> {
    let mut canvas = Canvas::new();
    let mut run = Run::default();
    let started = Instant::now();
    for frame in 0..frames {
        let begun = Instant::now();
        draw(&mut canvas, view, sprites, frame, moving);
        run.draw.add(begun.elapsed().as_micros());
        run.shown(screen.present(&canvas)?);
    }
    Ok((run, started.elapsed().as_micros()))
}

/// Draw on this thread while a second one presents the frame before: two
/// canvases go round between them.
fn threaded(
    screen: &mut dyn Screen,
    view: &View,
    sprites: &Sprites,
    frames: u32,
    moving: bool,
) -> io::Result<(Run, u128)> {
    let (to_show, shown_next) = mpsc::sync_channel::<Canvas>(1);
    let (give_back, free) = mpsc::channel::<Canvas>();
    for _ in 0..2 {
        give_back.send(Canvas::new()).map_err(io::Error::other)?;
    }
    let mut run = Run::default();
    let started = Instant::now();
    let presented = thread::scope(|scope| {
        let presenter = scope.spawn(move || -> io::Result<Vec<Times>> {
            let mut times = Vec::new();
            for canvas in shown_next {
                times.push(screen.present(&canvas)?);
                // The drawer may already be done with canvases.
                let _ = give_back.send(canvas);
            }
            Ok(times)
        });
        for frame in 0..frames {
            // Either channel closes only when the presenter has stopped on an error.
            let Ok(mut canvas) = free.recv() else { break };
            let begun = Instant::now();
            draw(&mut canvas, view, sprites, frame, moving);
            run.draw.add(begun.elapsed().as_micros());
            if to_show.send(canvas).is_err() {
                break;
            }
        }
        drop(to_show);
        presenter
            .join()
            .map_err(|_| io::Error::other("the presenting thread failed"))?
    })?;
    let elapsed = started.elapsed().as_micros();
    for times in presented {
        run.shown(times);
    }
    Ok((run, elapsed))
}

/// Runs every variant and returns its report line. The screen is left presenting
/// as the app does.
pub fn bench(
    screen: &mut dyn Screen,
    view: &View,
    sprites: &Sprites,
    frames: u32,
) -> io::Result<Vec<String>> {
    let frames = frames.max(1);
    let mut lines = Vec::new();
    for moving in [true, false] {
        for method in Method::ALL {
            for second_core in [false, true] {
                screen.set_method(method);
                let run = if second_core { threaded } else { serial };
                let (run, elapsed) = run(screen, view, sprites, frames, moving)?;
                let name = format!(
                    "{} {}{}",
                    if moving { "moving" } else { "still" },
                    method.name(),
                    if second_core { "+thread" } else { "" }
                );
                lines.push(run.line(&name, frames, elapsed));
            }
        }
    }
    screen.set_method(crate::present::chosen());
    Ok(lines)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::layout::screen_tests::{host, sprites};
    use crate::present::Memory;

    #[test]
    fn every_variant_is_measured_and_shows_every_frame() {
        let session = crate::contract::load(
            &host().join("../.."),
            &host().join("screens"),
            "chimera_wilds",
            1,
        )
        .expect("the game loads");
        session.handle("confirm").expect("a chimera");
        let view = session.view().expect("view");
        let sprites = sprites();
        let mut screen = Memory::mini_plus();
        let lines = bench(&mut screen, &view, &sprites, 7).expect("bench");
        assert_eq!(lines.len(), 20, "{lines:#?}");
        assert!(lines[0].starts_with("bench moving pixel fps "), "{lines:#?}");
        assert!(lines[19].starts_with("bench still changed+thread fps "), "{lines:#?}");
        // The last frame of a still run is on the screen, whole.
        let mut canvas = Canvas::new();
        draw(&mut canvas, &view, &sprites, 0, false);
        assert!(canvas.pixels.iter().rev().eq(screen.fb[..canvas.pixels.len()].iter())
            || canvas.pixels.iter().rev().eq(screen.fb[canvas.pixels.len()..].iter()));
    }
}
