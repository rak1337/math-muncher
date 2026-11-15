//! `zeta`: the nontrivial zeros of the Riemann zeta function on the critical line, and the
//! prime-power staircase ψ(x) rebuilt from them by the explicit formula.
//!
//! ζ(½ + it) is computed by Euler–Maclaurin summation, which is accurate in double precision
//! for the heights used here. Z(t) = e^{iθ(t)} ζ(½ + it) is real, so its sign changes mark
//! zeros, and bisection pins each one down. Every result is `numerical`: the zeros are
//! located, not proved, and the explicit formula is truncated after finitely many zeros.

use crate::error::{Error, Result};
use crate::explore::count;
use crate::json::Json;
use crate::number::sieve;
use std::f64::consts::PI;

/// Zeros returned by one request; the 200th lies near t ≈ 396.
pub const MAX_ZEROS: usize = 200;
/// Upper end of the ψ(x) window.
pub const MAX_PSI_TO: f64 = 500.0;
/// Samples of ψ(x) per curve.
pub const MAX_PSI_SAMPLES: usize = 1000;
/// Truncations of the explicit formula per request.
pub const MAX_ORDERS: usize = 8;

#[derive(Clone, Copy)]
struct C(f64, f64);

impl C {
    fn mul(self, o: C) -> C {
        C(self.0 * o.0 - self.1 * o.1, self.0 * o.1 + self.1 * o.0)
    }
    fn add(self, o: C) -> C {
        C(self.0 + o.0, self.1 + o.1)
    }
    fn scale(self, k: f64) -> C {
        C(self.0 * k, self.1 * k)
    }
    fn div(self, o: C) -> C {
        let d = o.0 * o.0 + o.1 * o.1;
        C(
            (self.0 * o.0 + self.1 * o.1) / d,
            (self.1 * o.0 - self.0 * o.1) / d,
        )
    }
}

/// n^(−s) for real n > 0.
fn pow_neg(n: f64, s: C) -> C {
    let l = n.ln();
    let m = (-s.0 * l).exp();
    C(m * (s.1 * l).cos(), -m * (s.1 * l).sin())
}

/// B₂ₖ / (2k)! for k = 1…12.
const BERNOULLI: [f64; 12] = [
    1.0 / 12.0,
    -1.0 / 720.0,
    1.0 / 30240.0,
    -1.0 / 1209600.0,
    1.0 / 47900160.0,
    -691.0 / 1307674368000.0,
    1.0 / 74724249600.0,
    -3617.0 / 10670622842880000.0,
    43867.0 / 5109094217170944000.0,
    -174611.0 / 802857662698291200000.0,
    77683.0 / 14101100039391805440000.0,
    -236364091.0 / 1693824136731743669452800000.0,
];

/// ζ(s) by Euler–Maclaurin with N chosen so the remainder is far below double rounding.
fn zeta(s: C) -> C {
    let n = 15 + (s.1.abs() / 3.0).ceil() as usize;
    let mut sum = C(0.0, 0.0);
    for k in 1..n {
        sum = sum.add(pow_neg(k as f64, s));
    }
    let nf = n as f64;
    let ns = pow_neg(nf, s);
    // N^(1−s)/(s−1) + N^(−s)/2
    sum = sum.add(ns.scale(nf).div(C(s.0 - 1.0, s.1)));
    sum = sum.add(ns.scale(0.5));
    // Σ B₂ₖ/(2k)! · s(s+1)…(s+2k−2) · N^(−s−2k+1)
    let mut rising = s;
    let mut power = ns.scale(1.0 / nf);
    for (k, b) in BERNOULLI.iter().enumerate() {
        if k > 0 {
            let j = (2 * k - 1) as f64;
            rising = rising.mul(C(s.0 + j, s.1)).mul(C(s.0 + j + 1.0, s.1));
            power = power.scale(1.0 / (nf * nf));
        }
        sum = sum.add(rising.mul(power).scale(*b));
    }
    sum
}

/// The Riemann–Siegel theta function, by its asymptotic series (accurate for t ≥ 10).
fn theta(t: f64) -> f64 {
    t / 2.0 * (t / (2.0 * PI)).ln() - t / 2.0 - PI / 8.0
        + 1.0 / (48.0 * t)
        + 7.0 / (5760.0 * t.powi(3))
        + 31.0 / (80640.0 * t.powi(5))
        + 127.0 / (430080.0 * t.powi(7))
}

/// Z(t) = e^{iθ(t)} ζ(½ + it), which is real.
pub fn hardy_z(t: f64) -> f64 {
    let z = zeta(C(0.5, t));
    let th = theta(t);
    z.0 * th.cos() - z.1 * th.sin()
}

/// The first `n` ordinates γ of zeros ½ + iγ, located by sign changes of Z and bisection.
pub fn zeros(n: usize) -> Vec<f64> {
    let mut out = Vec::with_capacity(n);
    let mut t = 10.0;
    let mut zt = hardy_z(t);
    while out.len() < n {
        // Neighbouring zeros are about 2π / ln(t/2π) apart; a fortieth of that leaves margin.
        let h = (2.0 * PI / (t / (2.0 * PI)).ln().max(1.0) / 40.0).min(0.1);
        let u = t + h;
        let zu = hardy_z(u);
        if zt == 0.0 || zt.signum() != zu.signum() {
            let (mut a, mut b, mut za) = (t, u, zt);
            for _ in 0..60 {
                let m = 0.5 * (a + b);
                let zm = hardy_z(m);
                if zm.signum() == za.signum() {
                    a = m;
                    za = zm;
                } else {
                    b = m;
                }
                if b - a < 1e-12 {
                    break;
                }
            }
            out.push(0.5 * (a + b));
        }
        t = u;
        zt = zu;
    }
    out
}

/// ψ(x) = Σ_{pᵏ ≤ x} ln p, at each sample.
fn chebyshev(xs: &[f64]) -> Vec<f64> {
    let top = xs.iter().cloned().fold(2.0, f64::max) as usize;
    let mut steps: Vec<(f64, f64)> = Vec::new();
    for p in sieve(top.max(2)) {
        let lp = (p as f64).ln();
        let mut q = p as f64;
        while q <= top as f64 {
            steps.push((q, lp));
            q *= p as f64;
        }
    }
    steps.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut i = 0;
    let mut acc = 0.0;
    xs.iter()
        .map(|&x| {
            while i < steps.len() && steps[i].0 <= x {
                acc += steps[i].1;
                i += 1;
            }
            acc
        })
        .collect()
}

/// ψ(x) from the explicit formula with the first `k` conjugate pairs of zeros.
fn explicit(x: f64, gammas: &[f64]) -> f64 {
    let lx = x.ln();
    let rx = x.sqrt();
    let mut s = x - (2.0 * PI).ln() - 0.5 * (1.0 - 1.0 / (x * x)).ln();
    for &g in gammas {
        let (c, si) = ((g * lx).cos(), (g * lx).sin());
        s -= 2.0 * rx * (0.5 * c + g * si) / (0.25 + g * g);
    }
    s
}

fn rounded(v: f64, digits: i32) -> f64 {
    if v == 0.0 || !v.is_finite() {
        return v;
    }
    let k = 10f64.powi(digits - 1 - v.abs().log10().floor() as i32);
    (v * k).round() / k
}

pub fn zeta_op(req: &Json) -> Result<Json> {
    let n = count(req, "zeros", 30, 1, MAX_ZEROS)?;
    let gammas = zeros(n);
    let mut out = Json::obj().set(
        "zeros",
        Json::Arr(gammas.iter().map(|&g| Json::Num(rounded(g, 12))).collect()),
    );
    if let Some(p) = req.get("psi") {
        let to = p.get("to").and_then(Json::as_f64).unwrap_or(100.0);
        if !(3.0..=MAX_PSI_TO).contains(&to) {
            return Err(Error::invalid(format!(
                "\"psi.to\" must be from 3 to {MAX_PSI_TO}"
            )));
        }
        let samples = count(p, "samples", 400, 8, MAX_PSI_SAMPLES)?;
        let orders: Vec<usize> = match p.get("orders") {
            None => vec![n],
            Some(Json::Arr(v)) if !v.is_empty() && v.len() <= MAX_ORDERS => v
                .iter()
                .map(|o| match o.as_f64() {
                    Some(k) if k.fract() == 0.0 && k >= 0.0 && k as usize <= n => Ok(k as usize),
                    _ => Err(Error::invalid(format!(
                        "each of \"psi.orders\" must be a whole number from 0 to \"zeros\" ({n})"
                    ))),
                })
                .collect::<Result<_>>()?,
            Some(_) => {
                return Err(Error::invalid(format!(
                    "\"psi.orders\" must be a list of 1 to {MAX_ORDERS} counts"
                )));
            }
        };
        // Start just above 1, where ln(1 − x⁻²) is still finite.
        let from = 1.5;
        let xs: Vec<f64> = (0..samples)
            .map(|i| from + (to - from) * i as f64 / (samples - 1) as f64)
            .collect();
        let exact = chebyshev(&xs);
        let waves: Vec<Json> = orders
            .iter()
            .map(|&k| {
                Json::Arr(
                    xs.iter()
                        .map(|&x| Json::Num(rounded(explicit(x, &gammas[..k]), 6)))
                        .collect(),
                )
            })
            .collect();
        out = out.set(
            "psi",
            Json::obj()
                .set(
                    "x",
                    Json::Arr(xs.iter().map(|&x| Json::Num(rounded(x, 6))).collect()),
                )
                .set(
                    "exact",
                    Json::Arr(exact.iter().map(|&v| Json::Num(rounded(v, 6))).collect()),
                )
                .set(
                    "orders",
                    Json::Arr(orders.iter().map(|&k| Json::Num(k as f64)).collect()),
                )
                .set("waves", Json::Arr(waves))
                .build(),
        );
    }
    Ok(out.set("evidence", "numerical").build())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_zeros_match_the_known_values() {
        // Odlyzko's tables.
        let known = [
            14.134725141734693,
            21.022039638771555,
            25.01085758014569,
            30.424876125859513,
            32.93506158773919,
        ];
        let z = zeros(5);
        for (a, b) in z.iter().zip(known) {
            assert!((a - b).abs() < 1e-8, "{a} vs {b}");
        }
    }

    #[test]
    fn the_hundredth_zero_is_found_and_none_is_skipped() {
        let z = zeros(100);
        assert!((z[99] - 236.5242296658162).abs() < 1e-7, "{}", z[99]);
        // Riemann–von Mangoldt: N(T) ≈ θ(T)/π + 1, here between the 100th and 101st zeros.
        let t = 237.0;
        assert_eq!((theta(t) / PI + 1.0).round() as usize, 100);
    }

    #[test]
    fn explicit_formula_approaches_the_staircase() {
        let g = zeros(100);
        // Between steps ψ is flat; ψ(30.5) = ψ(30) = ln of lcm(1…30).
        let truth = chebyshev(&[30.5])[0];
        assert!((explicit(30.5, &g) - truth).abs() < 0.6);
        assert!((explicit(30.5, &g[..3]) - truth).abs() > (explicit(30.5, &g) - truth).abs());
    }
}
