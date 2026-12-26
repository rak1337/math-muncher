//! The two-dimensional wave equation `u_tt = c²∇²u − γ u_t` on a grid of unit cells, by the
//! leapfrog scheme (numerical; second order in space and time):
//!
//! ```text
//! u⁽ⁿ⁺¹⁾ = (2u⁽ⁿ⁾ − (1 − γΔt/2) u⁽ⁿ⁻¹⁾ + (cΔt)² ∇²u⁽ⁿ⁾ + f⁽ⁿ⁾) / (1 + γΔt/2)
//! ```
//!
//! With `γ = 0` and no forcing this is exactly `u⁽ⁿ⁺¹⁾ = 2u⁽ⁿ⁾ − u⁽ⁿ⁻¹⁾ + c²Δt²∇²u⁽ⁿ⁾`.
//! It is stable when `cΔt ≤ 1/√2` (the CFL condition in two dimensions).
//!
//! Walls hold `u = 0`, and so does the outside of the grid. Lenses slow the wave by an
//! index `n ≥ 1`. Open edges add a sponge layer whose damping rises towards the border.
//!
//! A run is a pure function of the scene, so a caller can ask for any stretch of time.
//! When every cell is damped, the field forgets its past: the run starts from rest at the
//! point where everything older has decayed below `FORGET` of its size, so the cost of a
//! stretch does not grow with the time at which it starts.
//!
//! A caller playing a tank forward asks for stretch after stretch. `play` keeps a few
//! checkpoints of recent runs and resumes from one when it is the very state the requested
//! scene reaches at that step: the same tank, and the same drops released before it. Later
//! drops may differ, which is how a drop scheduled ahead is added without starting over.

use std::sync::Mutex;

pub const MAX_CELLS: usize = 100_000;
pub const MAX_SIDE: usize = 640;
/// The stability limit on `cΔt` for the five-point Laplacian in two dimensions.
pub const CFL: f64 = std::f64::consts::FRAC_1_SQRT_2;
/// Cell updates allowed in one request.
pub const MAX_WORK: usize = 240_000_000;
/// Older history counts as forgotten once it has decayed by this factor.
pub const FORGET: f64 = 1e-4;
const SPONGE: usize = 14;
const SPONGE_RATE: f64 = 0.32;
/// Steps between checkpoints, and how many are kept (at most 2 × 8 × `MAX_CELLS` values).
const SNAP: usize = 30;
const KEEP: usize = 8;

/// A Gaussian bump of displacement released from rest at step `at`.
#[derive(Clone, Debug, PartialEq)]
pub struct Drop {
    pub x: f64,
    pub y: f64,
    pub at: usize,
    pub amp: f64,
    pub width: f64,
    /// When above zero, the bump is a ring packet, `cos(2πr/wavelength)` under the Gaussian,
    /// which leaves as a train of ripples instead of one pulse.
    pub wavelength: f64,
}

/// A sinusoidal source along a segment of cells, switched on at step `at`.
#[derive(Clone, Debug, PartialEq)]
pub struct Tone {
    pub from: (f64, f64),
    pub to: (f64, f64),
    pub at: usize,
    pub amp: f64,
    /// Period in time units.
    pub period: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Lens {
    pub x: f64,
    pub y: f64,
    pub r: f64,
    pub n: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Scene {
    pub width: usize,
    pub height: usize,
    pub c: f64,
    pub dt: f64,
    pub damping: f64,
    pub open: bool,
    /// Filled rectangles of cells, `[x0, y0, x1, y1)`.
    pub walls: Vec<[usize; 4]>,
    pub lenses: Vec<Lens>,
    pub drops: Vec<Drop>,
    pub tones: Vec<Tone>,
}

pub struct Take {
    /// The step the simulation started from rest.
    pub start: usize,
    pub frames: Vec<Vec<f64>>,
    /// The conserved discrete energy at each frame (constant when undamped and unforced).
    pub energy: Vec<f64>,
    pub wall: Vec<bool>,
}

/// The state at the top of step `step`, before that step's drops: `cur` is uⁿ, `prev` uⁿ⁻¹.
#[derive(Clone)]
struct Point {
    /// The scene with only the drops released before `step`.
    key: Scene,
    start: usize,
    step: usize,
    prev: Vec<f64>,
    cur: Vec<f64>,
}

static MEMO: Mutex<Vec<Point>> = Mutex::new(Vec::new());

struct Field {
    w: usize,
    h: usize,
    /// (cΔt/n)² per cell; zero on walls.
    k2: Vec<f64>,
    /// γΔt/2 per cell.
    g: Vec<f64>,
    wall: Vec<bool>,
}

impl Scene {
    fn field(&self) -> Field {
        let (w, h) = (self.width, self.height);
        let mut wall = vec![false; w * h];
        for r in &self.walls {
            for y in r[1].min(h)..r[3].min(h) {
                for x in r[0].min(w)..r[2].min(w) {
                    wall[y * w + x] = true;
                }
            }
        }
        let base = self.c * self.dt;
        let mut k2 = vec![0.0; w * h];
        let mut g = vec![0.0; w * h];
        for y in 0..h {
            for x in 0..w {
                let i = y * w + x;
                if wall[i] {
                    continue;
                }
                let (px, py) = (x as f64 + 0.5, y as f64 + 0.5);
                let mut n = 1.0f64;
                for l in &self.lenses {
                    if (px - l.x).hypot(py - l.y) <= l.r {
                        n = n.max(l.n);
                    }
                }
                k2[i] = (base / n).powi(2);
                let mut gamma = self.damping;
                if self.open {
                    let d = x.min(y).min(w - 1 - x).min(h - 1 - y);
                    if d < SPONGE {
                        let s = (SPONGE - d) as f64 / SPONGE as f64;
                        gamma += SPONGE_RATE * s * s / self.dt;
                    }
                }
                g[i] = gamma * self.dt / 2.0;
            }
        }
        Field { w, h, k2, g, wall }
    }

    /// The step a run that must show step `from` can start from rest: zero unless every
    /// cell is damped, in which case older history has decayed by `FORGET` (amplitude
    /// falls at least as `e^(−γt/2)` for uniform damping `γ`).
    pub fn forget_from(&self, from: usize) -> usize {
        if self.damping <= 0.0 {
            return 0;
        }
        let horizon = (2.0 * (1.0 / FORGET).ln() / (self.damping * self.dt)).ceil() as usize;
        from.saturating_sub(horizon)
    }

    /// Runs the scene and records `frames` fields, `every` steps apart, from step `from`.
    pub fn run(&self, from: usize, frames: usize, every: usize) -> Take {
        self.simulate(self.rest(self.forget_from(from)), from, frames, every, None)
    }

    /// `run`, resuming from a checkpoint of an earlier run when one fits, and leaving
    /// checkpoints for the next stretch. Returns `None` when the work would pass `max_work`.
    pub fn play(&self, from: usize, frames: usize, every: usize, max_work: usize) -> Option<Take> {
        let end = from + frames.saturating_sub(1) * every.max(1);
        let fresh = self.forget_from(from);
        let found = {
            let memo = MEMO.lock().unwrap_or_else(|e| e.into_inner());
            memo.iter()
                // A run that started after `fresh` is missing drops that can still be seen.
                .filter(|p| p.start <= fresh && p.step <= from && p.step > fresh)
                .filter(|p| p.key == self.before(p.step))
                .max_by_key(|p| p.step)
                .cloned()
        };
        let origin = found.unwrap_or_else(|| self.rest(fresh));
        let cells = self.width * self.height;
        if (end - origin.step + 1).saturating_mul(cells) > max_work {
            return None;
        }
        let mut snaps = Vec::new();
        let take = self.simulate(origin, from, frames, every, Some(&mut snaps));
        let mut memo = MEMO.lock().unwrap_or_else(|e| e.into_inner());
        // Checkpoints of other tanks are of no further use once this one is playing.
        memo.retain(|p| p.key.width == self.width && p.key.height == self.height);
        for s in snaps {
            if !memo.iter().any(|p| p.step == s.step && p.key == s.key) {
                memo.push(s);
            }
        }
        let over = memo.len().saturating_sub(KEEP);
        memo.drain(..over);
        Some(take)
    }

    /// This scene with only the drops released before `step`.
    fn before(&self, step: usize) -> Scene {
        let mut s = self.clone();
        s.drops.retain(|d| d.at < step);
        s
    }

    fn rest(&self, start: usize) -> Point {
        let cells = self.width * self.height;
        Point {
            key: self.before(start),
            start,
            step: start,
            prev: vec![0.0; cells],
            cur: vec![0.0; cells],
        }
    }

    fn simulate(
        &self,
        origin: Point,
        from: usize,
        frames: usize,
        every: usize,
        mut snaps: Option<&mut Vec<Point>>,
    ) -> Take {
        let f = self.field();
        let (w, h) = (f.w, f.h);
        let Point {
            start,
            step: first,
            mut prev,
            mut cur,
            ..
        } = origin;
        let mut next = vec![0.0; w * h];
        let mut lap = vec![0.0; w * h];
        let mut take = Take {
            start,
            frames: Vec::with_capacity(frames),
            energy: Vec::with_capacity(frames),
            wall: f.wall.clone(),
        };
        // Tone cells, with the weight each segment puts on them.
        let tones: Vec<(Vec<usize>, &Tone)> = self
            .tones
            .iter()
            .map(|t| (segment_cells(t.from, t.to, w, h, &f.wall), t))
            .collect();
        let end = from + frames.saturating_sub(1) * every.max(1);
        let mut n = first;
        loop {
            if let Some(out) = snaps.as_deref_mut()
                && n > first
                && ((n - first).is_multiple_of(SNAP) || n == end)
            {
                out.push(Point {
                    key: self.before(n),
                    start,
                    step: n,
                    prev: prev.clone(),
                    cur: cur.clone(),
                });
            }
            // Drops released at this step (those before `start` have been forgotten).
            for d in self.drops.iter().filter(|d| d.at == n) {
                add_drop(d, &f, &mut cur, &mut prev);
            }
            if n >= from && (n - from).is_multiple_of(every.max(1)) {
                take.frames.push(cur.clone());
                take.energy.push(energy(&prev, &cur, &f, self.dt));
                if take.frames.len() == frames {
                    break;
                }
            }
            if n >= end {
                break;
            }
            laplacian(&cur, &mut lap, &f);
            for i in 0..w * h {
                if f.wall[i] {
                    next[i] = 0.0;
                    continue;
                }
                next[i] =
                    (2.0 * cur[i] - (1.0 - f.g[i]) * prev[i] + f.k2[i] * lap[i]) / (1.0 + f.g[i]);
            }
            let t = (n + 1) as f64 * self.dt;
            for (cells, tone) in &tones {
                if n < tone.at {
                    continue;
                }
                let age = t - tone.at as f64 * self.dt;
                // A one-period ramp keeps the switch-on from ringing the whole tank.
                let ramp = (age / tone.period).min(1.0);
                let s = tone.amp
                    * ramp
                    * (std::f64::consts::TAU * age / tone.period).sin()
                    * self.dt
                    * self.dt;
                for &i in cells {
                    next[i] += s / (1.0 + f.g[i]);
                }
            }
            std::mem::swap(&mut prev, &mut cur);
            std::mem::swap(&mut cur, &mut next);
            n += 1;
        }
        take
    }
}

fn add_drop(d: &Drop, f: &Field, cur: &mut [f64], prev: &mut [f64]) {
    let r = (3.0 * d.width).ceil() as isize;
    let (cx, cy) = (d.x.floor() as isize, d.y.floor() as isize);
    for y in (cy - r).max(0)..(cy + r + 1).min(f.h as isize) {
        for x in (cx - r).max(0)..(cx + r + 1).min(f.w as isize) {
            let i = y as usize * f.w + x as usize;
            if f.wall[i] {
                continue;
            }
            let (dx, dy) = (x as f64 + 0.5 - d.x, y as f64 + 0.5 - d.y);
            let r2 = dx * dx + dy * dy;
            let ring = if d.wavelength > 0.0 {
                (std::f64::consts::TAU * r2.sqrt() / d.wavelength).cos()
            } else {
                1.0
            };
            let v = d.amp * (-r2 / (2.0 * d.width * d.width)).exp() * ring;
            cur[i] += v;
            prev[i] += v;
        }
    }
}

fn segment_cells(a: (f64, f64), b: (f64, f64), w: usize, h: usize, wall: &[bool]) -> Vec<usize> {
    let len = (b.0 - a.0).hypot(b.1 - a.1);
    let steps = (len.ceil() as usize).max(1) * 2;
    let mut out: Vec<usize> = Vec::new();
    for k in 0..=steps {
        let s = k as f64 / steps as f64;
        let (x, y) = (a.0 + (b.0 - a.0) * s, a.1 + (b.1 - a.1) * s);
        if x < 0.0 || y < 0.0 || x >= w as f64 || y >= h as f64 {
            continue;
        }
        let i = y as usize * w + x as usize;
        if !wall[i] && !out.contains(&i) {
            out.push(i);
        }
    }
    out
}

/// The five-point Laplacian with `u = 0` outside the grid and on walls.
fn laplacian(u: &[f64], out: &mut [f64], f: &Field) {
    let (w, h) = (f.w, f.h);
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            let l = if x > 0 { u[i - 1] } else { 0.0 };
            let r = if x + 1 < w { u[i + 1] } else { 0.0 };
            let d = if y > 0 { u[i - w] } else { 0.0 };
            let t = if y + 1 < h { u[i + w] } else { 0.0 };
            out[i] = l + r + d + t - 4.0 * u[i];
        }
    }
}

/// The leapfrog scheme's conserved energy between steps n − 1 and n:
/// `½ Σ (uⁿ − uⁿ⁻¹)²/(cΔt)² − ½ Σ uⁿ·∇²uⁿ⁻¹`, scaled to time units. Damping and sources
/// change it; otherwise it is constant up to rounding.
fn energy(prev: &[f64], cur: &[f64], f: &Field, dt: f64) -> f64 {
    let (w, h) = (f.w, f.h);
    let mut kinetic = 0.0;
    let mut strain = 0.0;
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            if f.wall[i] {
                continue;
            }
            let v = cur[i] - prev[i];
            kinetic += v * v / f.k2[i];
            let l = if x > 0 { prev[i - 1] } else { 0.0 };
            let r = if x + 1 < w { prev[i + 1] } else { 0.0 };
            let d = if y > 0 { prev[i - w] } else { 0.0 };
            let t = if y + 1 < h { prev[i + w] } else { 0.0 };
            strain -= cur[i] * (l + r + d + t - 4.0 * prev[i]);
        }
    }
    0.5 * (kinetic + strain) * dt * dt
}

/// One of 64 printable symbols, `>`…`~` without the backslash, so JSON needs no escapes.
fn symbol(d: u32) -> char {
    let c = b'>' + d as u8;
    char::from(if c >= b'\\' { c + 1 } else { c })
}

/// Reads a symbol back; the inverse of `symbol`.
#[cfg(test)]
fn digit(c: u8) -> u32 {
    (if c > b'\\' { c - 1 } else { c } - b'>') as u32
}

/// Packs a field into two symbols per cell (see `symbol`):
/// 4096 levels across `[−range, range]`, clamped. Returns the text and the clamped count.
pub fn pack(values: &[f64], range: f64) -> (String, usize) {
    let mut s = String::with_capacity(values.len() * 2);
    let mut clamped = 0;
    for &v in values {
        let t = (v / range + 1.0) * 0.5 * 4095.0;
        if !(0.0..=4095.0).contains(&t) {
            clamped += 1;
        }
        let q = t.round().clamp(0.0, 4095.0) as u32;
        s.push(symbol(q >> 6));
        s.push(symbol(q & 63));
    }
    (s, clamped)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tank(open: bool, damping: f64) -> Scene {
        Scene {
            width: 48,
            height: 40,
            c: 1.0,
            dt: 0.5,
            damping,
            open,
            walls: vec![[20, 0, 22, 14], [20, 18, 22, 40]],
            lenses: vec![Lens {
                x: 34.0,
                y: 20.0,
                r: 6.0,
                n: 1.5,
            }],
            drops: vec![Drop {
                x: 10.0,
                y: 16.0,
                at: 0,
                amp: 1.0,
                width: 2.0,
                wavelength: 0.0,
            }],
            tones: vec![],
        }
    }

    #[test]
    fn undamped_leapfrog_conserves_its_energy() {
        let t = tank(false, 0.0).run(0, 41, 50);
        let e0 = t.energy[0];
        assert!(e0 > 0.0);
        for e in &t.energy {
            assert!((e - e0).abs() < 1e-9 * e0, "{e} vs {e0}");
        }
    }

    #[test]
    fn damping_drains_energy_and_open_edges_absorb() {
        let closed = tank(false, 0.02).run(0, 9, 100);
        assert!(closed.energy.windows(2).all(|w| w[1] <= w[0] + 1e-12));
        let open = tank(true, 0.0).run(0, 2, 600);
        let shut = tank(false, 0.0).run(0, 2, 600);
        assert!(open.energy[1] < 0.2 * shut.energy[1]);
    }

    #[test]
    fn a_forgetting_run_matches_the_full_history() {
        // With damping, starting from rest at the horizon changes nothing visible.
        let mut s = tank(false, 0.08);
        s.tones.push(Tone {
            from: (4.0, 4.0),
            to: (4.0, 36.0),
            at: 0,
            amp: 1.0,
            period: 6.0,
        });
        s.drops.push(Drop {
            x: 30.0,
            y: 30.0,
            at: 900,
            amp: 1.0,
            width: 2.0,
            wavelength: 0.0,
        });
        let from = 1200;
        assert!(s.forget_from(from) > 0);
        let quick = s.run(from, 1, 1);
        let full = s.simulate(s.rest(0), from, 1, 1, None);
        let cur = &full.frames[0];
        let peak = cur.iter().fold(0.0f64, |m, v| m.max(v.abs()));
        let err = quick.frames[0]
            .iter()
            .zip(cur)
            .fold(0.0f64, |m, (a, b)| m.max((a - b).abs()));
        assert!(peak > 0.01);
        assert!(err < 1e-3 * peak, "err {err} peak {peak}");
    }

    #[test]
    fn playing_on_from_a_checkpoint_matches_one_run() {
        // A scene of its own size, so other tests' checkpoints never fit it.
        let mut s = tank(false, 0.0);
        s.width = 47;
        let a = s.play(0, 4, 40, usize::MAX).unwrap();
        // A drop scheduled after the checkpoints so far does not invalidate them.
        s.drops.push(Drop {
            x: 30.0,
            y: 12.0,
            at: 170,
            amp: 0.5,
            width: 2.0,
            wavelength: 0.0,
        });
        let b = s.play(160, 3, 10, 70 * s.width * s.height).unwrap();
        let full = s.run(0, 23, 10);
        assert_eq!(a.frames[3], full.frames[12]);
        for k in 0..3 {
            assert_eq!(b.frames[k], full.frames[16 + k]);
            assert_eq!(b.energy[k], full.energy[16 + k]);
        }
        // Without a checkpoint the same stretch costs every step from rest.
        let mut fresh = s.clone();
        fresh.c = 0.9;
        assert!(fresh.play(160, 3, 10, 70 * s.width * s.height).is_none());
    }

    #[test]
    fn packing_round_trips_to_a_level() {
        let (s, clamped) = pack(&[-1.0, 0.0, 0.5, 3.0], 1.0);
        assert_eq!(clamped, 1);
        let q: Vec<u32> = s
            .as_bytes()
            .chunks(2)
            .map(|c| digit(c[0]) << 6 | digit(c[1]))
            .collect();
        assert_eq!(q, vec![0, 2048, 3071, 4095]);
        let all: String = (0..64).map(symbol).collect();
        assert!(
            all.bytes().all(|c| c.is_ascii_graphic())
                && (0..64).all(|d| digit(all.as_bytes()[d as usize]) == d)
        );
        assert!(!s.contains('"') && !s.contains('\\'));
    }

    #[test]
    fn scrubbing_back_in_a_damped_tank_keeps_the_whole_forgetting_horizon() {
        let mut s = tank(false, 0.08);
        // A size of its own, so other tests' checkpoints are not mixed in.
        s.width = 47;
        s.tones = vec![Tone {
            from: (4.0, 4.0),
            to: (4.0, 30.0),
            at: 0,
            amp: 0.3,
            period: 9.0,
        }];
        s.play(1200, 1, 1, usize::MAX).unwrap();
        let back = s.play(1010, 1, 1, usize::MAX).unwrap();
        let fresh = s.run(1010, 1, 1);
        assert_eq!(back.start, fresh.start);
        assert_eq!(back.frames, fresh.frames);
    }
}
