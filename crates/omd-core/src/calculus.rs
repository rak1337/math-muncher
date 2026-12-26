//! Symbolic differentiation (exact) and adaptive Gauss–Kronrod quadrature (numerical).

use crate::error::{Error, Result};
use crate::eval::Program;
use crate::expr::{Constant, Expr, Func};
use crate::rational::Q;
use crate::simplify::simplify;

/// d/d`var` of `e`, simplified. Valid wherever `e` is differentiable; `abs` differentiates
/// to `sign` and step functions to 0, which hold away from kinks and jumps.
pub fn derivative(e: &Expr, var: &str) -> Expr {
    simplify(&d(&simplify(e), var))
}

pub fn nth_derivative(e: &Expr, var: &str, order: u32) -> Expr {
    let mut out = simplify(e);
    for _ in 0..order {
        out = derivative(&out, var);
    }
    out
}

fn d(e: &Expr, v: &str) -> Expr {
    if !e.depends_on(v) {
        return Expr::zero();
    }
    match e {
        Expr::Var(_) => Expr::one(),
        Expr::Add(ts) => Expr::Add(ts.iter().map(|t| d(t, v)).collect()),
        Expr::Mul(fs) => Expr::Add(
            (0..fs.len())
                .filter(|&i| fs[i].depends_on(v))
                .map(|i| {
                    let mut p = fs.clone();
                    p[i] = d(&fs[i], v);
                    Expr::Mul(p)
                })
                .collect(),
        ),
        Expr::Pow(b, x) => {
            let (b, x) = (&**b, &**x);
            if !x.depends_on(v) {
                Expr::Mul(vec![
                    x.clone(),
                    Expr::pow(b.clone(), Expr::Add(vec![x.clone(), Expr::int(-1)])),
                    d(b, v),
                ])
            } else if !b.depends_on(v) {
                Expr::Mul(vec![e.clone(), ln(b), d(x, v)])
            } else {
                Expr::Mul(vec![
                    e.clone(),
                    Expr::Add(vec![
                        Expr::Mul(vec![d(x, v), ln(b)]),
                        Expr::Mul(vec![x.clone(), d(b, v), Expr::recip(b.clone())]),
                    ]),
                ])
            }
        }
        Expr::Func(f, a) => {
            let a0 = (**a).clone();
            let outer = match f {
                Func::Sin => Expr::func(Func::Cos, a0),
                Func::Cos => Expr::negated(Expr::func(Func::Sin, a0)),
                Func::Tan => Expr::pow(Expr::func(Func::Sec, a0), Expr::int(2)),
                Func::Sec => Expr::Mul(vec![
                    Expr::func(Func::Sec, a0.clone()),
                    Expr::func(Func::Tan, a0),
                ]),
                Func::Csc => Expr::negated(Expr::Mul(vec![
                    Expr::func(Func::Csc, a0.clone()),
                    Expr::func(Func::Cot, a0),
                ])),
                Func::Cot => Expr::negated(Expr::pow(Expr::func(Func::Csc, a0), Expr::int(2))),
                Func::Asin => Expr::pow(one_minus_sq(&a0), Expr::Rat(Q::new(-1, 2).expect("q"))),
                Func::Acos => Expr::negated(Expr::pow(
                    one_minus_sq(&a0),
                    Expr::Rat(Q::new(-1, 2).expect("q")),
                )),
                Func::Atan => {
                    Expr::recip(Expr::Add(vec![Expr::one(), Expr::pow(a0, Expr::int(2))]))
                }
                Func::Sinh => Expr::func(Func::Cosh, a0),
                Func::Cosh => Expr::func(Func::Sinh, a0),
                Func::Tanh => Expr::pow(Expr::func(Func::Cosh, a0), Expr::int(-2)),
                Func::Exp => Expr::pow(Expr::Const(Constant::E), a0),
                Func::Ln => Expr::recip(a0),
                Func::Abs => Expr::func(Func::Sign, a0),
                Func::Erf => Expr::Mul(vec![
                    Expr::Rat(Q::int(2)),
                    Expr::pow(
                        Expr::Const(Constant::Pi),
                        Expr::Rat(Q::new(-1, 2).expect("q")),
                    ),
                    Expr::pow(
                        Expr::Const(Constant::E),
                        Expr::negated(Expr::pow(a0, Expr::int(2))),
                    ),
                ]),
                Func::Sign | Func::Floor | Func::Ceil => return Expr::zero(),
            };
            Expr::Mul(vec![outer, d(a, v)])
        }
        Expr::Rat(_) | Expr::Float(_) | Expr::Const(_) => Expr::zero(),
    }
}

fn ln(b: &Expr) -> Expr {
    Expr::func(Func::Ln, b.clone())
}

fn one_minus_sq(a: &Expr) -> Expr {
    Expr::Add(vec![
        Expr::one(),
        Expr::negated(Expr::pow(a.clone(), Expr::int(2))),
    ])
}

// ---------- quadrature ----------

const XGK: [f64; 8] = [
    0.991_455_371_120_812_6,
    0.949_107_912_342_758_5,
    0.864_864_423_359_769_1,
    0.741_531_185_599_394_4,
    0.586_087_235_467_691_1,
    0.405_845_151_377_397_2,
    0.207_784_955_007_898_5,
    0.0,
];
const WGK: [f64; 8] = [
    0.022_935_322_010_529_22,
    0.063_092_092_629_978_55,
    0.104_790_010_322_250_2,
    0.140_653_259_715_525_9,
    0.169_004_726_639_267_9,
    0.190_350_578_064_785_4,
    0.204_432_940_075_298_9,
    0.209_482_141_084_727_8,
];
const WG: [f64; 4] = [
    0.129_484_966_168_869_7,
    0.279_705_391_489_276_7,
    0.381_830_050_505_118_9,
    0.417_959_183_673_469_4,
];

#[derive(Clone, Debug, PartialEq)]
pub struct Integral {
    pub value: f64,
    /// Kronrod–Gauss difference summed over subintervals: an estimate, not a bound.
    pub error_estimate: f64,
    pub evaluations: usize,
    pub subintervals: usize,
    pub converged: bool,
}

struct Piece {
    a: f64,
    b: f64,
    value: f64,
    error: f64,
}

fn gk15(f: &mut dyn FnMut(f64) -> f64, a: f64, b: f64) -> Result<Piece> {
    let c = 0.5 * (a + b);
    let h = 0.5 * (b - a);
    let mut check = |x: f64| -> Result<f64> {
        let y = f(x);
        if y.is_finite() {
            Ok(y)
        } else {
            Err(Error::undefined(format!(
                "The integrand is undefined or infinite near x = {}",
                crate::print::to_text(&Expr::Float(round_sig(x, 6)))
            )))
        }
    };
    let fc = check(c)?;
    let mut k = fc * WGK[7];
    let mut g = fc * WG[3];
    for j in 0..7 {
        let x = h * XGK[j];
        let s = check(c - x)? + check(c + x)?;
        k += WGK[j] * s;
        if j % 2 == 1 {
            g += WG[j / 2] * s;
        }
    }
    Ok(Piece {
        a,
        b,
        value: k * h,
        error: ((k - g) * h).abs(),
    })
}

pub fn round_sig(x: f64, digits: i32) -> f64 {
    if x == 0.0 || !x.is_finite() {
        return x;
    }
    let p = 10f64.powi(digits - 1 - x.abs().log10().floor() as i32);
    if !p.is_finite() {
        // Below about 1e-300 the scale overflows; the number is kept as it is.
        return x;
    }
    (x * p).round() / p
}

/// Signed integral of `program` over `var` from `a` to `b`; reversed bounds negate.
/// Any non-finite sample is an error: improper integrals are out of scope.
pub fn integrate(
    program: &Program,
    values: &[f64],
    slot: usize,
    a: f64,
    b: f64,
    tolerance: f64,
    max_evaluations: usize,
) -> Result<Integral> {
    if !a.is_finite() || !b.is_finite() {
        return Err(Error::new(
            crate::error::ErrorKind::Unsupported,
            "Bounds must be finite numbers",
        ));
    }
    if a == b {
        return Ok(Integral {
            value: 0.0,
            error_estimate: 0.0,
            evaluations: 0,
            subintervals: 0,
            converged: true,
        });
    }
    let (lo, hi, sign) = if a < b { (a, b, 1.0) } else { (b, a, -1.0) };
    let mut vals = values.to_vec();
    let mut evaluations = 0usize;
    let mut f = |x: f64| {
        evaluations += 1;
        program.eval_at(&mut vals, slot, x)
    };
    let mut pieces = vec![gk15(&mut f, lo, hi)?];
    let tol = tolerance.max(1e-14);
    let mut converged = false;
    loop {
        let total: f64 = pieces.iter().map(|p| p.value).sum();
        let err: f64 = pieces.iter().map(|p| p.error).sum();
        if err <= tol.max(tol * total.abs()) {
            converged = true;
            break;
        }
        if pieces.len() * 30 + 15 > max_evaluations || pieces.len() >= 2000 {
            break;
        }
        let worst = pieces
            .iter()
            .enumerate()
            .max_by(|x, y| x.1.error.total_cmp(&y.1.error))
            .map(|(i, _)| i)
            .expect("non-empty");
        let p = pieces.swap_remove(worst);
        let m = 0.5 * (p.a + p.b);
        if m <= p.a || m >= p.b {
            break;
        }
        pieces.push(gk15(&mut f, p.a, m)?);
        pieces.push(gk15(&mut f, m, p.b)?);
    }
    let value: f64 = pieces.iter().map(|p| p.value).sum();
    let error_estimate: f64 = pieces.iter().map(|p| p.error).sum();
    let subintervals = pieces.len();
    Ok(Integral {
        value: sign * value,
        error_estimate,
        evaluations,
        subintervals,
        converged,
    })
}

/// Repeated integrals from the left end of a uniform grid. `f` holds samples at
/// `x_0 … x_n` (n even) with spacing `h`. The k-th returned array is f integrated
/// k + 1 times from `x_0`, at the even points `x_0, x_2, …, x_n`.
///
/// Two chains of cumulative trapezoids run side by side, one on every point and one on
/// every other point. Both have errors that expand in h², so Richardson's rule combines
/// them level by level. The returned bound is the largest correction it made: a
/// numerical estimate of the error, not a guarantee.
pub fn repeated_integrals(f: &[f64], h: f64, levels: usize) -> (Vec<Vec<f64>>, f64) {
    fn cumulative(y: &[f64], h: f64) -> Vec<f64> {
        let mut out = Vec::with_capacity(y.len());
        let mut s = 0.0;
        out.push(0.0);
        for w in y.windows(2) {
            s += 0.5 * h * (w[0] + w[1]);
            out.push(s);
        }
        out
    }
    let mut fine = f.to_vec();
    let mut coarse: Vec<f64> = f.iter().step_by(2).copied().collect();
    let mut out = Vec::with_capacity(levels);
    let mut bound = 0.0f64;
    for _ in 0..levels {
        fine = cumulative(&fine, h);
        coarse = cumulative(&coarse, 2.0 * h);
        let level = coarse
            .iter()
            .enumerate()
            .map(|(i, &c)| {
                let t = fine[2 * i];
                bound = bound.max((t - c).abs() / 3.0);
                t + (t - c) / 3.0
            })
            .collect();
        out.push(level);
    }
    (out, bound)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;
    use crate::print::to_text;

    fn dx(src: &str) -> String {
        to_text(&derivative(&parse(src).unwrap(), "x"))
    }

    #[test]
    fn derivatives() {
        assert_eq!(dx("x^3 + 2x"), "3x^2 + 2");
        assert_eq!(dx("sin(x^2)"), "2x*cos(x^2)");
        assert_eq!(dx("e^(3x)"), "3e^(3x)");
        assert_eq!(dx("ln x"), "1/x");
        assert_eq!(dx("sqrt x"), "1/(2sqrt(x))");
        assert_eq!(dx("x^x"), "x^x*(ln(x) + 1)");
        assert_eq!(dx("a x^2 + b"), "2a*x");
        assert_eq!(dx("|x|"), "sign(x)");
        assert_eq!(dx("tan x"), "sec(x)^2");
        assert_eq!(
            to_text(&nth_derivative(&parse("x^4").unwrap(), "x", 3)),
            "24x"
        );
    }

    fn integral(src: &str, a: f64, b: f64) -> Result<Integral> {
        let e = simplify(&parse(src).unwrap());
        let p = Program::compile(&e, &["x".into()]).unwrap();
        integrate(&p, &[0.0], 0, a, b, 1e-10, 20_000)
    }

    #[test]
    fn quadrature() {
        let r = integral("x^2", 0.0, 2.0).unwrap();
        assert!((r.value - 8.0 / 3.0).abs() < 1e-12 && r.converged);
        assert!((integral("x^2", 2.0, 0.0).unwrap().value + 8.0 / 3.0).abs() < 1e-12);
        assert!((integral("sin x", 0.0, std::f64::consts::PI).unwrap().value - 2.0).abs() < 1e-12);
        assert!((integral("|x|", -1.0, 1.0).unwrap().value - 1.0).abs() < 1e-9);
        assert!((integral("floor(x)", 0.0, 3.0).unwrap().value - 3.0).abs() < 1e-6);
        assert!(integral("1/x", -1.0, 1.0).is_err());
        assert!(integral("sqrt(x)", -1.0, 1.0).is_err());
    }

    #[test]
    fn rounding_keeps_the_smallest_numbers() {
        assert_eq!(round_sig(1e-304, 7), 1e-304);
        assert_eq!(round_sig(-5e-324, 12), -5e-324);
        assert!((round_sig(1.23456789e-200, 3) / 1.23e-200 - 1.0).abs() < 1e-14);
    }
}
