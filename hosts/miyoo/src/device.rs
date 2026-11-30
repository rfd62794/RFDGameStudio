//! `/dev/fb0` and `/dev/input/event0`. The Mini Plus panel is mounted upside
//! down, so every frame is written rotated by 180 degrees.

use std::fs::{File, OpenOptions};
use std::io::{self, Read};
use std::os::fd::AsRawFd;
use std::time::{Duration, Instant};

use host_core::intent::Intent;
use host_core::present::{chosen, Copier, Geometry, Method, Screen, Times};
use host_core::render::{Canvas, HEIGHT, WIDTH};
use host_core::runner::{Event, Front};

use crate::keys::{from_key, key_event, pressed_key};

const FBIOGET_VSCREENINFO: u32 = 0x4600;
const FBIOGET_FSCREENINFO: u32 = 0x4602;
const FBIOPAN_DISPLAY: u32 = 0x4606;

/// `struct fb_var_screeninfo` is 40 32-bit words (160 bytes) in `linux/fb.h`.
#[repr(C)]
#[derive(Clone, Copy)]
struct VarInfo {
    xres: u32,
    yres: u32,
    xres_virtual: u32,
    yres_virtual: u32,
    xoffset: u32,
    yoffset: u32,
    bits_per_pixel: u32,
    rest: [u32; 33],
}

/// `struct fb_fix_screeninfo`.
#[repr(C)]
struct FixInfo {
    id: [u8; 16],
    smem_start: libc::c_ulong,
    smem_len: u32,
    kind: u32,
    type_aux: u32,
    visual: u32,
    xpanstep: u16,
    ypanstep: u16,
    ywrapstep: u16,
    line_length: u32,
    mmio_start: libc::c_ulong,
    mmio_len: u32,
    accel: u32,
    capabilities: u16,
    reserved: [u16; 2],
}

fn check(ret: libc::c_int, what: &str) -> io::Result<()> {
    if ret < 0 {
        let e = io::Error::last_os_error();
        return Err(io::Error::new(e.kind(), format!("{what}: {e}")));
    }
    Ok(())
}

/// Rows must hold whole 4-byte pixels, and at least a row of them; a stride of
/// zero would also divide by zero in `present`.
fn check_stride(stride: u32, xres: u32) -> io::Result<()> {
    if !stride.is_multiple_of(4) || u64::from(stride) < u64::from(xres) * 4 {
        return Err(io::Error::other(format!(
            "fb0 stride {stride} does not fit {xres} pixels of 4 bytes"
        )));
    }
    Ok(())
}

pub struct Framebuffer {
    file: File,
    var: VarInfo,
    first_yoffset: u32,
    map: *mut u8,
    len: usize,
    stride: usize,
    copier: Copier,
}

// SAFETY: the mapping belongs to this value alone, so it may move to the thread
// that presents.
unsafe impl Send for Framebuffer {}

impl Framebuffer {
    pub fn open() -> io::Result<Framebuffer> {
        let file = OpenOptions::new().read(true).write(true).open("/dev/fb0")?;
        let fd = file.as_raw_fd();
        // SAFETY: both structs match the kernel layouts and outlive the calls.
        let (var, fix) = unsafe {
            let mut var: VarInfo = std::mem::zeroed();
            let mut fix: FixInfo = std::mem::zeroed();
            check(libc::ioctl(fd, FBIOGET_VSCREENINFO as _, &mut var), "FBIOGET_VSCREENINFO")?;
            check(libc::ioctl(fd, FBIOGET_FSCREENINFO as _, &mut fix), "FBIOGET_FSCREENINFO")?;
            (var, fix)
        };
        eprintln!(
            "fb0: {}x{} virtual {}x{} bpp {} stride {} yoffset {}",
            var.xres, var.yres, var.xres_virtual, var.yres_virtual,
            var.bits_per_pixel, fix.line_length, var.yoffset
        );
        if var.bits_per_pixel != 32 || (var.xres as usize) < WIDTH || (var.yres as usize) < HEIGHT {
            return Err(io::Error::other("fb0 is not at least 640x480 at 32 bpp"));
        }
        check_stride(fix.line_length, var.xres)?;
        let len = fix.smem_len as usize;
        eprintln!("present: {}", chosen().name());
        // SAFETY: maps the length the driver reports for this descriptor.
        let map = unsafe {
            libc::mmap(std::ptr::null_mut(), len, libc::PROT_READ | libc::PROT_WRITE,
                libc::MAP_SHARED, fd, 0)
        };
        if map == libc::MAP_FAILED {
            return Err(io::Error::last_os_error());
        }
        Ok(Framebuffer {
            file, var, first_yoffset: var.yoffset, map: map.cast(), len,
            stride: fix.line_length as usize,
            copier: Copier::new(chosen()),
        })
    }

    fn pan(&mut self) -> io::Result<()> {
        // SAFETY: `var` is the struct the driver filled, with a new yoffset.
        let ret = unsafe {
            libc::ioctl(self.file.as_raw_fd(), FBIOPAN_DISPLAY as _, &mut self.var)
        };
        check(ret, "FBIOPAN_DISPLAY")
    }
}

impl Screen for Framebuffer {
    fn set_method(&mut self, method: Method) {
        self.copier = Copier::new(method);
    }

    /// Writes into the next page, then pans to it.
    fn present(&mut self, canvas: &Canvas) -> io::Result<Times> {
        let yres = self.var.yres as usize;
        let by_size = self.len / (self.stride * yres);
        let shape = Geometry {
            xres: self.var.xres as usize,
            yres,
            // `check_stride` made sure rows hold whole pixels.
            stride: self.stride / 4,
            pages: ((self.var.yres_virtual as usize) / yres).min(by_size).max(1),
        };
        let page = (self.var.yoffset as usize / yres + 1) % shape.pages;
        let started = Instant::now();
        // SAFETY: the mapping is `len` bytes long, starts on a page boundary and
        // is only reached through `self`.
        let pixels = unsafe { std::slice::from_raw_parts_mut(self.map.cast::<u32>(), self.len / 4) };
        self.copier.copy(&canvas.pixels, pixels, &shape, page);
        let copy_us = started.elapsed().as_micros();
        self.var.yoffset = (page * yres) as u32;
        self.pan()?;
        Ok(Times {
            copy_us,
            pan_us: started.elapsed().as_micros() - copy_us,
        })
    }
}

impl Drop for Framebuffer {
    fn drop(&mut self) {
        self.var.yoffset = self.first_yoffset;
        if let Err(e) = self.pan() {
            eprintln!("restore: {e}");
        }
        // SAFETY: unmaps exactly what `open` mapped.
        unsafe { libc::munmap(self.map.cast(), self.len) };
    }
}

pub struct Buttons {
    file: File,
    /// Whether A is down, from the presses and releases read so far.
    confirm_down: bool,
}

impl Buttons {
    /// The device is not grabbed, so Onion's `keymon` keeps power and volume.
    pub fn open() -> io::Result<Buttons> {
        Ok(Buttons {
            file: File::open("/dev/input/event0")?,
            confirm_down: false,
        })
    }

    /// Whether an event can be read within `wait`.
    fn ready(&self, wait: Duration) -> io::Result<bool> {
        let mut fd = libc::pollfd {
            fd: self.file.as_raw_fd(),
            events: libc::POLLIN,
            revents: 0,
        };
        let millis = i32::try_from(wait.as_millis()).unwrap_or(i32::MAX);
        // SAFETY: one descriptor, which outlives the call.
        let ready = unsafe { libc::poll(&mut fd, 1, millis) };
        if ready < 0 {
            let error = io::Error::last_os_error();
            if error.kind() != io::ErrorKind::Interrupted {
                return Err(error);
            }
        }
        Ok(ready > 0)
    }

    /// The next mapped button press. With `wait`, gives up with `None` once that
    /// long passes without an event; without it, blocks.
    pub fn next_intent(&mut self, wait: Option<Duration>) -> io::Result<Option<Intent>> {
        let size = std::mem::size_of::<libc::input_event>();
        let mut record = vec![0u8; size];
        // One deadline, so that releases and the system's repeats do not stretch
        // the wait.
        let deadline = wait.map(|wait| Instant::now() + wait);
        loop {
            if let Some(deadline) = deadline {
                if !self.ready(deadline.saturating_duration_since(Instant::now()))? {
                    return Ok(None);
                }
            }
            self.file.read_exact(&mut record)?;
            if let Some((code, value)) = key_event(&record) {
                if from_key(code) == Some(Intent::Confirm) {
                    self.confirm_down = value != 0;
                }
            }
            if let Some(intent) = pressed_key(&record).and_then(from_key) {
                return Ok(Some(intent));
            }
            // An event that is no press must not keep a wait that is over alive.
            if deadline.is_some_and(|deadline| Instant::now() >= deadline) {
                return Ok(None);
            }
        }
    }

    pub fn confirm_held(&self) -> bool {
        self.confirm_down
    }
}

/// The panel and the buttons, as the shared loop plays on them.
pub struct Device {
    // Declared first, so that the screen is put back before the buttons close.
    fb: Framebuffer,
    buttons: Buttons,
}

impl Device {
    pub fn open() -> io::Result<Device> {
        let buttons = Buttons::open()?;
        let fb = Framebuffer::open()?;
        Ok(Device { fb, buttons })
    }
}

impl Front for Device {
    fn present(&mut self, canvas: &Canvas) -> io::Result<Times> {
        self.fb.present(canvas)
    }

    /// Presses made meanwhile wait in the input queue.
    fn hold(&mut self, time: Duration) -> io::Result<()> {
        std::thread::sleep(time);
        Ok(())
    }

    fn next(&mut self, wait: Option<Duration>) -> io::Result<Event> {
        Ok(match self.buttons.next_intent(wait)? {
            Some(intent) => Event::Pressed(intent),
            None => Event::Idle,
        })
    }

    fn confirm_held(&mut self) -> bool {
        self.buttons.confirm_held()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_usable_stride_is_accepted() {
        assert!(check_stride(2560, 640).is_ok());
        assert!(check_stride(2564, 640).is_ok());
        for bad in [0, 2556, 2562] {
            assert!(check_stride(bad, 640).is_err(), "{bad}");
        }
    }
}
