//! Series and sums: Taylor polynomials (exact coefficients when every derivative at the
//! centre simplifies to a rational), Fourier coefficients of a function on one period,
//! the discrete Fourier transform of a closed curve (for epicycles) and Riemann sums.

use crate::calculus::nth_derivative;
use crate::error::{Error, Result};
use crate::eval::Program;
use crate::expr::Expr;
use crate::rational::Q;
use crate::simplify::simplify;
use std::f64::consts::TAU;

pub const MAX_TAYLOR_ORDER: u32 = 12;
const MAX_DERIVATIVE_NODES: usize = 6000;

pub enum Coeff {
    Exact(Q),
    Numerical(f64),
}

impl Coeff {
    pub fn value(&self) -> f64 {
        match self {
            Coeff::Exact(q) => q.to_f64(),
            Coeff::Numerical(v) => *v,
        }
    }
}

pub struct Taylor {
    /// cₖ, so that f(x) ≈ Σ cₖ (x − a)ᵏ.
    pub coeffs: Vec<Coeff>,
    /// True when derivatives grew past the node budget and the order was cut short.
    pub truncated: bool,
}

/// `eval_at(k, d)` evaluates the k-th derivative `d` at the centre numerically.
pub fn taylor(
    e: &Expr,
    var: &str,
    at: &Expr,
    order: u32,
    mut eval_at: impl FnMut(&Expr) -> Result<f64>,
) -> Result<Taylor> {
    let mut coeffs = Vec::new();
    let mut d = e.clone();
    let mut fact = Q::ONE;
    let mut truncated = false;
    for k in 0..=order.min(MAX_TAYLOR_ORDER) {
        if k > 0 {
            d = nth_derivative(&d, var, 1);
            if d.node_count() > MAX_DERIVATIVE_NODES {
                truncated = true;
                break;
            }
            fact = fact
                .mul(Q::int(k as i128))
                .ok_or_else(|| Error::budget("Order too high"))?;
        }
        let exact = simplify(&d.substitute(var, at))
            .as_rat()
            .and_then(|v| v.div(fact));
        coeffs.push(match exact {
            Some(q) => Coeff::Exact(q),
            None => {
                let v = eval_at(&d)?;
                if !v.is_finite() {
                    return Err(Error::undefined(format!(
                        "The derivative of order {k} is undefined at the centre"
                    )));
                }
                Coeff::Numerical(v / fact.to_f64())
            }
        });
    }
    Ok(Taylor { coeffs, truncated })
}

/// Horner evaluation of Σ cₖ (x − a)ᵏ for the first `n` coefficients.
pub fn poly(coeffs: &[f64], a: f64, x: f64) -> f64 {
    coeffs.iter().rev().fold(0.0, |acc, c| acc * (x - a) + c)
}

pub struct Fourier {
    pub a0: f64,
    pub a: Vec<f64>,
    pub b: Vec<f64>,
    pub evaluations: usize,
}

/// Coefficients on one period [from, to] by the midpoint rule with `n` points
/// (numerical; spectrally accurate for smooth periodic functions, first-order at jumps).
pub fn fourier(
    p: &Program,
    values: &[f64],
    slot: usize,
    from: f64,
    to: f64,
    terms: usize,
    n: usize,
) -> Result<Fourier> {
    let mut vals = values.to_vec();
    let period = to - from;
    let mut ys = Vec::with_capacity(n);
    for k in 0..n {
        let x = from + period * (k as f64 + 0.5) / n as f64;
        let y = p.eval_at(&mut vals, slot, x);
        if !y.is_finite() {
            return Err(Error::undefined(format!(
                "The function is undefined at x = {}",
                crate::calculus::round_sig(x, 6)
            )));
        }
        ys.push((x, y));
    }
    let w = 2.0 / n as f64;
    let a0 = ys.iter().map(|(_, y)| y).sum::<f64>() * w / 2.0;
    let (mut a, mut b) = (Vec::new(), Vec::new());
    for m in 1..=terms {
        let om = TAU * m as f64 / period;
        let (mut sa, mut sb) = (0.0, 0.0);
        for (x, y) in &ys {
            let t = om * x;
            sa += y * t.cos();
            sb += y * t.sin();
        }
        a.push(sa * w);
        b.push(sb * w);
    }
    Ok(Fourier {
        a0,
        a,
        b,
        evaluations: n,
    })
}

pub fn fourier_sum(f: &Fourier, terms: usize, period: f64, x: f64) -> f64 {
    let mut s = f.a0;
    for m in 0..terms.min(f.a.len()) {
        let t = TAU * (m + 1) as f64 * x / period;
        s += f.a[m] * t.cos() + f.b[m] * t.sin();
    }
    s
}

/// One epicycle: z(t) = Σ cₖ e^{i·freq·t}, t ∈ [0, 2π).
pub struct Epicycle {
    pub freq: i32,
    pub re: f64,
    pub im: f64,
}

/// DFT of a closed curve, all frequencies −n/2 … n/2, sorted by amplitude.
pub fn epicycles(points: &[(f64, f64)], keep: usize) -> Vec<Epicycle> {
    let n = points.len();
    let half = (n / 2) as i32;
    let mut out: Vec<Epicycle> = (-half..=half - i32::from(n.is_multiple_of(2)))
        .map(|k| {
            let (mut re, mut im) = (0.0, 0.0);
            for (j, &(x, y)) in points.iter().enumerate() {
                let t = -TAU * k as f64 * j as f64 / n as f64;
                let (c, s) = (t.cos(), t.sin());
                re += x * c - y * s;
                im += x * s + y * c;
            }
            Epicycle {
                freq: k,
                re: re / n as f64,
                im: im / n as f64,
            }
        })
        .collect();
    out.sort_by(|a, b| {
        b.re.hypot(b.im)
            .total_cmp(&a.re.hypot(a.im))
            .then(a.freq.abs().cmp(&b.freq.abs()))
    });
    out.truncate(keep);
    out
}

#[derive(Clone, Copy, PartialEq)]
pub enum Rule {
    Left,
    Right,
    Mid,
    Trapezoid,
}

impl Rule {
    pub fn from_name(s: &str) -> Option<Rule> {
        match s {
            "left" => Some(Rule::Left),
            "right" => Some(Rule::Right),
            "mid" | "midpoint" => Some(Rule::Mid),
            "trapezoid" => Some(Rule::Trapezoid),
            _ => None,
        }
    }
}

/// Riemann pieces `(x0, x1, left height, right height)` and their sum.
pub fn riemann(
    p: &Program,
    values: &[f64],
    slot: usize,
    a: f64,
    b: f64,
    n: usize,
    rule: Rule,
) -> Result<(Vec<[f64; 4]>, f64)> {
    let mut vals = values.to_vec();
    let h = (b - a) / n as f64;
    let mut pieces = Vec::with_capacity(n);
    let mut sum = 0.0;
    for k in 0..n {
        let (x0, x1) = (a + k as f64 * h, a + (k + 1) as f64 * h);
        let mut f = |x: f64| {
            let y = p.eval_at(&mut vals, slot, x);
            if y.is_finite() {
                Ok(y)
            } else {
                Err(Error::undefined(format!(
                    "The function is undefined at x = {}",
                    crate::calculus::round_sig(x, 6)
                )))
            }
        };
        let (l, r) = match rule {
            Rule::Left => {
                let y = f(x0)?;
                (y, y)
            }
            Rule::Right => {
                let y = f(x1)?;
                (y, y)
            }
            Rule::Mid => {
                let y = f((x0 + x1) / 2.0)?;
                (y, y)
            }
            Rule::Trapezoid => (f(x0)?, f(x1)?),
        };
        sum += (l + r) / 2.0 * h;
        pieces.push([x0, x1, l, r]);
    }
    Ok((pieces, sum))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;
    use std::f64::consts::PI;

    fn prog(src: &str) -> Program {
        Program::compile(&simplify(&parse(src).unwrap()), &["x".into()]).unwrap()
    }

    #[test]
    fn taylor_of_exp_and_sin_are_exact() {
        let e = parse("e^x").unwrap();
        let t = taylor(&e, "x", &Expr::zero(), 5, |_| Ok(f64::NAN)).unwrap();
        let want = [1, 1, 2, 6, 24, 120];
        for (c, w) in t.coeffs.iter().zip(want) {
            assert!(matches!(c, Coeff::Exact(q) if *q == Q::new(1, w).unwrap()));
        }
        let s = taylor(&parse("sin x").unwrap(), "x", &Expr::zero(), 3, |_| {
            Ok(f64::NAN)
        })
        .unwrap();
        assert!(matches!(s.coeffs[3], Coeff::Exact(q) if q == Q::new(-1, 6).unwrap()));
    }

    #[test]
    fn fourier_recovers_a_trig_polynomial_and_riemann_converges() {
        let p = prog("1 + 3 cos(x) - 2 sin(3x)");
        let f = fourier(&p, &[0.0], 0, -PI, PI, 4, 256).unwrap();
        assert!((f.a0 - 1.0).abs() < 1e-12);
        assert!((f.a[0] - 3.0).abs() < 1e-12 && (f.b[2] + 2.0).abs() < 1e-12);
        assert!((fourier_sum(&f, 4, TAU, 0.7) - p.eval(&[0.7])).abs() < 1e-10);
        let (_, s) = riemann(&prog("x^2"), &[0.0], 0, 0.0, 1.0, 1000, Rule::Mid).unwrap();
        assert!((s - 1.0 / 3.0).abs() < 1e-6);
        let ring: Vec<(f64, f64)> = (0..64)
            .map(|j| {
                let t = TAU * j as f64 / 64.0;
                (2.0 * t.cos(), 2.0 * t.sin())
            })
            .collect();
        let ep = epicycles(&ring, 3);
        assert_eq!(ep[0].freq, 1);
        assert!((ep[0].re - 2.0).abs() < 1e-12);
    }
}
