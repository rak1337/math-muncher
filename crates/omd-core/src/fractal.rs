//! Escape-time fractals `z ↦ zᵖ + c` (sampled: one point per pixel, a finite iteration
//! cap; a point that has not escaped is only *probably* in the set).

pub struct Escape {
    /// Smooth escape count per pixel, row 0 at the top; −1 for points that did not escape.
    pub counts: Vec<f32>,
    pub iterations: u64,
    pub inside: usize,
}

pub struct Frame {
    pub julia: Option<(f64, f64)>,
    pub power: u32,
    pub center: (f64, f64),
    pub span: f64,
    pub width: usize,
    pub height: usize,
    pub max_iter: u32,
}

#[inline]
fn step(zr: f64, zi: f64, p: u32) -> (f64, f64) {
    if p == 2 {
        return (zr * zr - zi * zi, 2.0 * zr * zi);
    }
    let (mut ar, mut ai) = (zr, zi);
    for _ in 1..p {
        let t = ar * zr - ai * zi;
        ai = ar * zi + ai * zr;
        ar = t;
    }
    (ar, ai)
}

pub fn escape(f: &Frame) -> Escape {
    let step_px = f.span / (f.width.max(2) - 1) as f64;
    let x0 = f.center.0 - f.span / 2.0;
    let y0 = f.center.1 + step_px * (f.height - 1) as f64 / 2.0;
    let p = f.power.clamp(2, 8);
    let ln_p = (p as f64).ln();
    let bail = 256.0f64;
    let mut counts = Vec::with_capacity(f.width * f.height);
    let mut iterations = 0u64;
    let mut inside = 0;
    for j in 0..f.height {
        let y = y0 - j as f64 * step_px;
        for i in 0..f.width {
            let x = x0 + i as f64 * step_px;
            let (mut zr, mut zi, cr, ci) = match f.julia {
                Some((cr, ci)) => (x, y, cr, ci),
                None => (0.0, 0.0, x, y),
            };
            // Main cardioid and period-2 bulb of the quadratic Mandelbrot set.
            if f.julia.is_none() && p == 2 {
                let q = (x - 0.25).powi(2) + y * y;
                if q * (q + (x - 0.25)) <= 0.25 * y * y || (x + 1.0).powi(2) + y * y <= 0.0625 {
                    counts.push(-1.0);
                    inside += 1;
                    continue;
                }
            }
            let mut n = 0;
            let mut r2 = zr * zr + zi * zi;
            while n < f.max_iter && r2 <= bail * bail {
                let (a, b) = step(zr, zi, p);
                zr = a + cr;
                zi = b + ci;
                r2 = zr * zr + zi * zi;
                n += 1;
            }
            iterations += n as u64;
            if n >= f.max_iter {
                counts.push(-1.0);
                inside += 1;
            } else {
                // Smooth count: n + 1 − log_p(log|z|).
                let nu = n as f64 + 1.0 - (r2.sqrt().ln().ln() / ln_p);
                counts.push(nu.max(0.0) as f32);
            }
        }
    }
    Escape {
        counts,
        iterations,
        inside,
    }
}

/// The first `n` points of the orbit of `z₀` (Julia) or of 0 (Mandelbrot), stopping on escape.
pub fn orbit(
    julia: Option<(f64, f64)>,
    power: u32,
    point: (f64, f64),
    n: usize,
) -> Vec<(f64, f64)> {
    let (mut zr, mut zi, cr, ci) = match julia {
        Some((cr, ci)) => (point.0, point.1, cr, ci),
        None => (0.0, 0.0, point.0, point.1),
    };
    let mut out = vec![(zr, zi)];
    for _ in 0..n {
        let (a, b) = step(zr, zi, power.clamp(2, 8));
        zr = a + cr;
        zi = b + ci;
        out.push((zr, zi));
        if zr * zr + zi * zi > 1e6 {
            break;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn origin_is_inside_and_two_escapes() {
        let f = Frame {
            julia: None,
            power: 2,
            center: (0.0, 0.0),
            span: 4.0,
            width: 3,
            height: 3,
            max_iter: 200,
        };
        let e = escape(&f);
        // Centre pixel (0,0) is in the set; the corner (−2, 2) escapes.
        assert_eq!(e.counts[4], -1.0);
        assert!(e.counts[0] >= 0.0);
        // c = −1 has the 2-cycle 0, −1, 0, …
        let o = orbit(None, 2, (-1.0, 0.0), 4);
        assert_eq!(
            o,
            vec![(0.0, 0.0), (-1.0, 0.0), (0.0, 0.0), (-1.0, 0.0), (0.0, 0.0)]
        );
    }
}
