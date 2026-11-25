//! Adaptive curve sampling and sampled feature detection. Everything here is evidence
//! from finitely many floating-point samples: narrow features can be missed.

use crate::eval::Program;

pub const MAX_SAMPLE_EVALUATIONS: usize = 60_000;
const MAX_DEPTH: u32 = 12;

#[derive(Clone, Debug, Default)]
pub struct Curve {
    /// Continuous pieces, each a flat `[x0, y0, x1, y1, …]` list.
    pub segments: Vec<Vec<f64>>,
    pub evaluations: usize,
    /// Jumps or asymptotes where a piece was deliberately broken.
    pub breaks: usize,
    /// The evaluation budget ran out; later intervals were not refined.
    pub truncated: bool,
}

struct Sampler<'a> {
    p: &'a Program,
    vals: Vec<f64>,
    slot: usize,
    tol: f64,
    jump: f64,
    /// Visible y-range widened by one view height; steep parts beyond it are never cut.
    near: (f64, f64),
    budget: usize,
    curve: Curve,
    current: Vec<f64>,
}

impl Sampler<'_> {
    fn f(&mut self, x: f64) -> f64 {
        self.curve.evaluations += 1;
        self.p.eval_at(&mut self.vals, self.slot, x)
    }
    fn push(&mut self, x: f64, y: f64) {
        self.current.push(x);
        self.current.push(y);
    }
    fn cut(&mut self) {
        // A lone point beside a pole is not a drawable piece.
        if self.current.len() >= 4 {
            let seg = std::mem::take(&mut self.current);
            self.curve.segments.push(seg);
        }
        self.current.clear();
    }
    fn exhausted(&self) -> bool {
        self.curve.evaluations >= self.budget
    }

    /// Bisects towards the boundary between a finite and a non-finite sample.
    fn edge(&mut self, mut good: f64, mut bad: f64) -> (f64, f64) {
        let mut gy = self.f(good);
        for _ in 0..30 {
            let m = 0.5 * (good + bad);
            let y = self.f(m);
            if y.is_finite() {
                good = m;
                gy = y;
            } else {
                bad = m;
            }
        }
        (good, gy)
    }

    /// Emits points after `(x0, y0)` up to and including `(x1, y1)`.
    fn refine(&mut self, x0: f64, y0: f64, x1: f64, y1: f64, depth: u32, parent_dy: f64) {
        let (f0, f1) = (y0.is_finite(), y1.is_finite());
        if !f0 && !f1 {
            return;
        }
        if f0 != f1 {
            if self.exhausted() {
                self.cut();
                return;
            }
            if f0 {
                let (ex, ey) = self.edge(x0, x1);
                self.push(ex, ey);
                self.cut();
            } else {
                self.cut();
                let (ex, ey) = self.edge(x1, x0);
                self.push(ex, ey);
                self.push(x1, y1);
            }
            return;
        }
        let dy = (y1 - y0).abs();
        if self.exhausted() {
            self.curve.truncated = true;
            if dy > self.jump {
                self.cut();
                self.curve.breaks += 1;
            }
            self.push(x1, y1);
            return;
        }
        let xm = 0.5 * (x0 + x1);
        let ym = self.f(xm);
        if !ym.is_finite() {
            self.refine(x0, y0, xm, ym, depth + 1, f64::INFINITY);
            self.refine(xm, ym, x1, y1, depth + 1, f64::INFINITY);
            return;
        }
        let bend = (ym - 0.5 * (y0 + y1)).abs();
        if depth >= MAX_DEPTH {
            // A continuous function's steps shrink as the interval halves; a jump's do not.
            let inside = |y: f64| y >= self.near.0 && y <= self.near.1;
            let stuck = dy > 8.0 * self.tol && dy > 0.9 * parent_dy && (inside(y0) || inside(y1));
            let pole = dy > self.jump && y0.signum() != y1.signum();
            if stuck || pole {
                self.cut();
                self.curve.breaks += 1;
            }
            self.push(x1, y1);
            return;
        }
        if bend <= self.tol && dy <= self.jump {
            self.push(x1, y1);
            return;
        }
        self.refine(x0, y0, xm, ym, depth + 1, dy);
        self.refine(xm, ym, x1, y1, depth + 1, dy);
    }
}

/// What to sample: the x-interval, the visible y-range (which sets the curvature
/// tolerance and jump threshold), the starting grid and an evaluation budget.
#[derive(Clone, Copy, Debug)]
pub struct Window {
    pub from: f64,
    pub to: f64,
    pub view: (f64, f64),
    pub base: usize,
    pub budget: usize,
}

/// Samples `program` along `slot` with every other slot fixed by `values`.
pub fn sample(program: &Program, values: &[f64], slot: usize, w: Window) -> Curve {
    let Window {
        from: a,
        to: b,
        view,
        base,
        budget,
    } = w;
    let base = base.clamp(8, 4000);
    let height = (view.1 - view.0).abs().max(1e-12);
    let mut s = Sampler {
        p: program,
        vals: values.to_vec(),
        slot,
        tol: height * 0.0015,
        jump: height * 0.5,
        near: (view.0.min(view.1) - height, view.0.max(view.1) + height),
        budget: budget.min(MAX_SAMPLE_EVALUATIONS),
        curve: Curve::default(),
        current: Vec::new(),
    };
    let step = (b - a) / base as f64;
    let mut x0 = a;
    let mut y0 = s.f(x0);
    if y0.is_finite() {
        s.push(x0, y0);
    }
    for i in 1..=base {
        let x1 = if i == base { b } else { a + step * i as f64 };
        let y1 = s.f(x1);
        s.refine(x0, y0, x1, y1, 0, f64::INFINITY);
        x0 = x1;
        y0 = y1;
    }
    s.cut();
    s.curve.breaks = s.curve.breaks.min(s.curve.segments.len().saturating_sub(1));
    s.curve
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind {
    Minimum,
    Maximum,
}

#[derive(Clone, Debug, Default)]
pub struct Features {
    pub roots: Vec<(f64, f64)>,
    pub extrema: Vec<(f64, f64, Kind)>,
    pub evaluations: usize,
    pub grid: usize,
}

const GRID: usize = 1200;
const MAX_FEATURES: usize = 200;

fn bisect(f: &mut dyn FnMut(f64) -> f64, mut a: f64, mut b: f64, fa: f64) -> f64 {
    let mut sa = fa.signum();
    for _ in 0..80 {
        let m = 0.5 * (a + b);
        if m <= a || m >= b {
            break;
        }
        let fm = f(m);
        if fm == 0.0 {
            return m;
        }
        if fm.signum() == sa {
            a = m;
            sa = fm.signum();
        } else {
            b = m;
        }
    }
    0.5 * (a + b)
}

fn push_unique(list: &mut Vec<f64>, x: f64, tol: f64) -> bool {
    if list.iter().any(|&r| (r - x).abs() <= tol) || list.len() >= MAX_FEATURES {
        return false;
    }
    list.push(x);
    true
}

/// Roots (sign changes and touching zeros) and turning points of `f` on `[a, b]`.
/// `df` must be the derivative of `f` with the same slots.
pub fn features(
    f: &Program,
    df: &Program,
    values: &[f64],
    slot: usize,
    a: f64,
    b: f64,
) -> Features {
    let mut out = Features {
        grid: GRID,
        ..Features::default()
    };
    let mut vals = values.to_vec();
    let mut dvals = values.to_vec();
    let evals = std::cell::Cell::new(0usize);
    let mut fx = |x: f64| {
        evals.set(evals.get() + 1);
        f.eval_at(&mut vals, slot, x)
    };
    let step = (b - a) / GRID as f64;
    let xs: Vec<f64> = (0..=GRID)
        .map(|i| if i == GRID { b } else { a + step * i as f64 })
        .collect();
    let ys: Vec<f64> = xs.iter().map(|&x| fx(x)).collect();
    let scale = ys
        .iter()
        .filter(|y| y.is_finite())
        .fold(0.0f64, |m, y| m.max(y.abs()))
        .max(1e-300);
    let tol_x = step * 1e-3;
    let mut roots = Vec::new();
    for i in 0..GRID {
        let (x0, x1, y0, y1) = (xs[i], xs[i + 1], ys[i], ys[i + 1]);
        if y0 == 0.0 {
            push_unique(&mut roots, x0, tol_x);
        }
        if i + 1 == GRID && y1 == 0.0 {
            push_unique(&mut roots, x1, tol_x);
        }
        if y0.is_finite() && y1.is_finite() && y0 * y1 < 0.0 {
            let r = bisect(&mut fx, x0, x1, y0);
            let fr = fx(r);
            // Reject sign changes through poles and jumps: the value must actually vanish.
            if fr.is_finite() && fr.abs() <= 1e-7 * (1.0 + y0.abs().max(y1.abs())) {
                push_unique(&mut roots, r, tol_x);
            }
        }
    }
    let mut dfx = |x: f64| {
        evals.set(evals.get() + 1);
        df.eval_at(&mut dvals, slot, x)
    };
    let ds: Vec<f64> = xs.iter().map(|&x| dfx(x)).collect();
    let mut turning = Vec::new();
    for i in 0..GRID {
        let (x0, x1, d0, d1) = (xs[i], xs[i + 1], ds[i], ds[i + 1]);
        // A slope of exactly zero on a grid point turns there if its neighbours disagree.
        if d0 == 0.0 && i > 0 && ds[i - 1].is_finite() && d1.is_finite() && ds[i - 1] * d1 < 0.0 {
            if push_unique(&mut turning, x0, tol_x) {
                let kind = if ds[i - 1] > 0.0 {
                    Kind::Maximum
                } else {
                    Kind::Minimum
                };
                out.extrema.push((x0, 0.0, kind));
            }
            continue;
        }
        if !(d0.is_finite() && d1.is_finite()) || d0 * d1 >= 0.0 {
            continue;
        }
        let r = bisect(&mut dfx, x0, x1, d0);
        if !push_unique(&mut turning, r, tol_x) {
            continue;
        }
        let kind = if d0 > 0.0 {
            Kind::Maximum
        } else {
            Kind::Minimum
        };
        out.extrema.push((r, 0.0, kind));
    }
    for e in &mut out.extrema {
        e.1 = fx(e.0);
    }
    out.extrema.retain(|(x, y, kind)| {
        let (l, r) = (fx(x - step * 0.5), fx(x + step * 0.5));
        y.is_finite()
            && l.is_finite()
            && r.is_finite()
            && match kind {
                Kind::Minimum => *y <= l + 1e-12 * scale && *y <= r + 1e-12 * scale,
                Kind::Maximum => *y >= l - 1e-12 * scale && *y >= r - 1e-12 * scale,
            }
    });
    // Zeros that touch the axis without crossing appear as extrema with value ≈ 0.
    for (x, y, _) in &out.extrema {
        if y.abs() <= 1e-10 * (1.0 + scale) {
            push_unique(&mut roots, *x, step);
        }
    }
    roots.sort_by(f64::total_cmp);
    out.roots = roots.into_iter().map(|x| (x, fx(x))).collect();
    out.extrema.sort_by(|a, b| a.0.total_cmp(&b.0));
    out.evaluations = evals.get();
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::calculus::derivative;
    use crate::parse::parse;
    use crate::simplify::simplify;

    fn prog(src: &str) -> (Program, Program) {
        let e = simplify(&parse(src).unwrap());
        let s = ["x".to_string()];
        (
            Program::compile(&e, &s).unwrap(),
            Program::compile(&derivative(&e, "x"), &s).unwrap(),
        )
    }

    #[test]
    fn breaks_at_asymptotes_and_jumps_not_smooth_curves() {
        let (p, _) = prog("tan x");
        let c = sample(
            &p,
            &[0.0],
            0,
            Window {
                from: -5.0,
                to: 5.0,
                view: (-5.0, 5.0),
                base: 400,
                budget: 40_000,
            },
        );
        assert_eq!(
            c.segments.len(),
            5,
            "tan has four asymptotes in [-5, 5]: ±π/2, ±3π/2"
        );
        let (p, _) = prog("floor x");
        assert_eq!(
            sample(
                &p,
                &[0.0],
                0,
                Window {
                    from: -2.5,
                    to: 2.5,
                    view: (-3.0, 3.0),
                    base: 400,
                    budget: 40_000
                }
            )
            .segments
            .len(),
            6
        );
        let (p, _) = prog("sin(10x) + x^3");
        assert_eq!(
            sample(
                &p,
                &[0.0],
                0,
                Window {
                    from: -3.0,
                    to: 3.0,
                    view: (-20.0, 20.0),
                    base: 400,
                    budget: 40_000
                }
            )
            .segments
            .len(),
            1
        );
        let (p, _) = prog("sqrt x");
        let c = sample(
            &p,
            &[0.0],
            0,
            Window {
                from: -2.0,
                to: 2.0,
                view: (-2.0, 2.0),
                base: 400,
                budget: 40_000,
            },
        );
        assert_eq!(c.segments.len(), 1);
        assert!(
            c.segments[0][0].abs() < 1e-6,
            "curve reaches the domain edge at 0"
        );
    }

    #[test]
    fn finds_crossing_touching_roots_and_rejects_poles() {
        let (p, d) = prog("x^3 - x");
        let f = features(&p, &d, &[0.0], 0, -2.0, 2.0);
        assert_eq!(f.roots.len(), 3);
        assert_eq!(f.extrema.len(), 2);
        let (p, d) = prog("(x - 1)^2");
        let f = features(&p, &d, &[0.0], 0, -3.0, 3.0);
        assert_eq!(f.roots.len(), 1);
        assert!((f.roots[0].0 - 1.0).abs() < 1e-6);
        let (p, d) = prog("1/x");
        assert!(features(&p, &d, &[0.0], 0, -2.0, 2.1).roots.is_empty());
        let (p, d) = prog("abs(x)");
        assert_eq!(features(&p, &d, &[0.0], 0, -2.0, 2.1).extrema.len(), 1);
        // Both turning points of this cubic land exactly on the grid.
        let (p, d) = prog("x^3 - 3x + 5");
        let f = features(&p, &d, &[0.0], 0, -10.0, 10.0);
        assert_eq!(f.extrema.len(), 2);
        assert!((f.extrema[0].0 + 1.0).abs() < 1e-9 && f.extrema[0].2 == Kind::Maximum);
        assert!((f.extrema[1].1 - 3.0).abs() < 1e-9 && f.extrema[1].2 == Kind::Minimum);
    }
}
