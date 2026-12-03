//! Symbolic antiderivatives by a small set of rules: linearity, a table of elementary
//! forms, substitution (∫ f(g)·g′), integration by parts for polynomial × exp / trig /
//! log / inverse trig, and rational functions whose denominator has degree at most 2.
//! Other rational functions go to [`crate::ratint`], which is complete up to its limits.
//!
//! Every answer is checked by differentiating it back. An answer that fails the check is
//! never returned; a form the rules do not cover is an `unsupported` error.

use crate::calculus::derivative;
use crate::equiv::{Verdict, equivalent};
use crate::error::{Error, ErrorKind, Result};
use crate::expr::{Constant, Expr, Func};
use crate::ratint::{self, Refusal};
use crate::rational::Q;
use crate::simplify::{expand, simplify};

/// Rule applications allowed for one request.
pub const MAX_STEPS: usize = 4000;
const MAX_DEPTH: usize = 14;
/// Largest polynomial degree handled by parts and by division.
const MAX_DEGREE: usize = 12;
/// The substitution variable. `#` cannot appear in parsed input.
const U: &str = "#u";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Check {
    /// d/dx of the answer simplifies to the integrand.
    Symbolic,
    /// d/dx of the answer agrees with the integrand at sampled points.
    Numerical,
}

#[derive(Clone, Debug)]
pub struct Antiderivative {
    pub expr: Expr,
    pub check: Check,
    /// The answer uses ln|·|, so separate intervals may need separate constants.
    pub uses_log_abs: bool,
}

pub fn antiderivative(e: &Expr, v: &str) -> Result<Antiderivative> {
    let e = simplify(e);
    if e.contains_step() {
        return Err(unsupported(
            "Antiderivatives of floor, ceil and sign are not supported",
        ));
    }
    let mut ctx = Ctx { steps: 0, depth: 0 };
    let mut found = ctx.integ(&e, v);
    let over_budget = ctx.steps > MAX_STEPS;
    // Rational functions have a complete algorithm; use it when the rules give up.
    if (found.is_none() || over_budget)
        && let Some((num, den)) = ratint::parts(&e, v)
    {
        found = Some(ratint::integrate(&num, &den, v).map_err(|r| match r {
            Refusal::TooLarge => Error::budget(format!(
                "Rational functions are integrated up to denominator degree {}",
                ratint::MAX_DEGREE
            )),
            Refusal::Overflow => {
                Error::budget("The exact arithmetic outgrew 128-bit rationals".to_string())
            }
            Refusal::NotFound => unsupported(
                "No antiderivative found with rational numbers and square roots alone; \
                 it may need roots of a cubic or higher",
            ),
        })?);
    } else if over_budget {
        return Err(Error::budget(format!(
            "The search for an antiderivative passed {MAX_STEPS} steps"
        )));
    }
    let Some(f) = found else {
        return Err(unsupported(
            "No antiderivative found: this form is outside the supported rules",
        ));
    };
    let f = tidy(&simplify(&f));
    let back = derivative(&f, v);
    let check = match equivalent(&back, &e)? {
        Verdict::Identical => Check::Symbolic,
        Verdict::AgreesNumerically { .. } => Check::Numerical,
        // A rule produced something that does not differentiate back: report nothing
        // rather than a wrong answer.
        Verdict::Different { .. } | Verdict::Inconclusive => {
            return Err(unsupported("No antiderivative found that could be checked"));
        }
    };
    Ok(Antiderivative {
        uses_log_abs: has_log_abs(&f),
        expr: f,
        check,
    })
}

fn unsupported(message: &str) -> Error {
    Error::new(ErrorKind::Unsupported, message)
}

fn has_log_abs(e: &Expr) -> bool {
    match e {
        Expr::Func(Func::Ln, a) => matches!(**a, Expr::Func(Func::Abs, _)) || has_log_abs(a),
        Expr::Func(_, a) => has_log_abs(a),
        Expr::Add(xs) | Expr::Mul(xs) => xs.iter().any(has_log_abs),
        Expr::Pow(b, x) => has_log_abs(b) || has_log_abs(x),
        _ => false,
    }
}

/// Drops `abs` around expressions that are positive everywhere: ln|x² + 1| → ln(x² + 1).
fn tidy(e: &Expr) -> Expr {
    let out = match e {
        Expr::Func(Func::Abs, a) if positive(a) => return tidy(a),
        Expr::Func(f, a) => Expr::func(*f, tidy(a)),
        Expr::Add(xs) => Expr::Add(xs.iter().map(tidy).collect()),
        Expr::Mul(xs) => Expr::Mul(xs.iter().map(tidy).collect()),
        Expr::Pow(b, x) => Expr::pow(tidy(b), tidy(x)),
        other => other.clone(),
    };
    simplify(&out)
}

/// True for sums of positive constants and even powers with a positive constant, like
/// `x^2 + 1`, and for exponentials and `cosh`.
fn positive(e: &Expr) -> bool {
    match e {
        Expr::Rat(q) => !q.is_negative() && !q.is_zero(),
        Expr::Const(_) => true,
        Expr::Func(Func::Cosh | Func::Exp, _) => true,
        Expr::Pow(b, x) => match (b.as_rat(), x.as_rat()) {
            (_, Some(k)) if k.is_int() && k.numer() % 2 == 0 => true,
            (Some(q), _) => !q.is_negative() && !q.is_zero(),
            _ => matches!(**b, Expr::Const(_)),
        },
        Expr::Add(ts) => {
            ts.iter().all(|t| positive(t) || nonnegative(t)) && ts.iter().any(positive)
        }
        Expr::Mul(fs) => fs.iter().all(positive),
        _ => false,
    }
}

fn nonnegative(e: &Expr) -> bool {
    match e {
        Expr::Pow(_, x) => x.as_rat().is_some_and(|k| k.is_int() && k.numer() % 2 == 0),
        Expr::Func(Func::Abs, _) => true,
        Expr::Mul(fs) => fs.iter().all(|f| positive(f) || nonnegative(f)),
        other => positive(other),
    }
}

struct Ctx {
    steps: usize,
    depth: usize,
}

fn rat(n: i128, d: i128) -> Expr {
    Expr::Rat(Q::new(n, d).expect("nonzero denominator"))
}
fn mul(xs: Vec<Expr>) -> Expr {
    Expr::Mul(xs)
}
fn add(xs: Vec<Expr>) -> Expr {
    Expr::Add(xs)
}
fn div(a: Expr, b: Expr) -> Expr {
    mul(vec![a, Expr::recip(b)])
}
fn f(func: Func, a: Expr) -> Expr {
    Expr::func(func, a)
}
fn ln_abs(a: Expr) -> Expr {
    f(Func::Ln, f(Func::Abs, a))
}
fn qx(q: Q) -> Expr {
    Expr::Rat(q)
}

impl Ctx {
    fn integ(&mut self, e: &Expr, v: &str) -> Option<Expr> {
        self.steps += 1;
        if self.steps > MAX_STEPS || self.depth > MAX_DEPTH {
            return None;
        }
        self.depth += 1;
        let out = self.integ_inner(&simplify(e), v);
        self.depth -= 1;
        out
    }

    fn integ_inner(&mut self, e: &Expr, v: &str) -> Option<Expr> {
        let x = Expr::var(v);
        if !e.depends_on(v) {
            return Some(mul(vec![e.clone(), x]));
        }
        if let Expr::Add(ts) = e {
            let mut out = Vec::with_capacity(ts.len());
            for t in ts {
                out.push(self.integ(t, v)?);
            }
            return Some(add(out));
        }
        if let Expr::Mul(fs) = e {
            let (c, rest): (Vec<Expr>, Vec<Expr>) =
                fs.iter().cloned().partition(|t| !t.depends_on(v));
            if !c.is_empty() {
                let rest = if rest.len() == 1 {
                    rest[0].clone()
                } else {
                    mul(rest)
                };
                return Some(mul(vec![mul(c), self.integ(&rest, v)?]));
            }
        }
        if let Some(t) = table(e, v) {
            return Some(t);
        }
        if let Some(r) = self.rational(e, v) {
            return Some(r);
        }
        if let Some(s) = self.substitute(e, v) {
            return Some(s);
        }
        if let Some(p) = self.parts(e, v) {
            return Some(p);
        }
        // Products and powers of sums: multiply out and try term by term.
        if needs_expanding(e)
            && let Ok(x) = expand(e)
            && x != *e
        {
            return self.integ(&x, v);
        }
        None
    }

    /// ∫ k·outer(g)·g′ = k·∫outer(u) du at u = g, for each factor that could be outer(g).
    fn substitute(&mut self, e: &Expr, v: &str) -> Option<Expr> {
        let fs: Vec<Expr> = match e {
            Expr::Mul(fs) => fs.clone(),
            other => vec![other.clone()],
        };
        let u = Expr::var(U);
        for i in 0..fs.len() {
            let rest: Vec<Expr> = fs
                .iter()
                .enumerate()
                .filter(|&(j, _)| j != i)
                .map(|(_, t)| t.clone())
                .collect();
            for (outer, g) in candidates(&fs[i], v, &u) {
                if g == Expr::var(v) {
                    continue;
                }
                let gp = derivative(&g, v);
                if gp.is_zero() {
                    continue;
                }
                let k = simplify(&div(mul(rest.clone()), gp));
                if k.depends_on(v) {
                    continue;
                }
                if let Some(big) = self.integ(&outer, U) {
                    return Some(mul(vec![k, big.substitute(U, &g)]));
                }
            }
        }
        None
    }

    /// ∫ P·T for a polynomial P: tabular parts when T is exp, sin, cos, sinh or cosh of a
    /// linear argument; ∫ u dv with u = T when T is ln, atan, asin or acos.
    fn parts(&mut self, e: &Expr, v: &str) -> Option<Expr> {
        let Expr::Mul(fs) = e else { return None };
        for i in 0..fs.len() {
            let t = &fs[i];
            let rest: Vec<Expr> = fs
                .iter()
                .enumerate()
                .filter(|&(j, _)| j != i)
                .map(|(_, t)| t.clone())
                .collect();
            let p = simplify(&mul(rest));
            if fs.len() == 2
                && let Some(r) = exp_trig(t, &p, v)
            {
                return Some(r);
            }
            if is_log_like(t, v) && power_of(&p, v) {
                let pint = simplify(&self.integ(&p, v)?);
                let tail = simplify(&mul(vec![pint.clone(), derivative(t, v)]));
                let rest = self.integ(&tail, v)?;
                return Some(add(vec![mul(vec![pint, t.clone()]), Expr::negated(rest)]));
            }
            if poly(&p, v).is_none_or(|c| c.len() > MAX_DEGREE + 1) {
                continue;
            }
            if cycles(t, v) {
                // Σ (−1)^k P^(k) · T_(k+1), where T_(k+1) is T integrated k + 1 times.
                let mut terms = Vec::new();
                let mut pk = p.clone();
                let mut tk = t.clone();
                let mut sign = 1;
                while !pk.is_zero() {
                    tk = simplify(&self.integ(&tk, v)?);
                    terms.push(mul(vec![Expr::int(sign), pk.clone(), tk.clone()]));
                    pk = derivative(&pk, v);
                    sign = -sign;
                }
                return Some(add(terms));
            }
            if is_log_like(t, v) {
                let pint = simplify(&self.integ(&p, v)?);
                let tail = simplify(&mul(vec![pint.clone(), derivative(t, v)]));
                let rest = self.integ(&tail, v)?;
                return Some(add(vec![mul(vec![pint, t.clone()]), Expr::negated(rest)]));
            }
        }
        None
    }

    /// N(x)/D(x) with rational coefficients and deg D ≤ 2: divide, then integrate the
    /// remainder over a linear or quadratic denominator.
    fn rational(&mut self, e: &Expr, v: &str) -> Option<Expr> {
        let fs: Vec<Expr> = match e {
            Expr::Mul(fs) => fs.clone(),
            other => vec![other.clone()],
        };
        let mut den = None;
        let mut num = Vec::new();
        for t in fs {
            match &t {
                Expr::Pow(b, k) if k.as_rat() == Some(Q::MINUS_ONE) && b.depends_on(v) => {
                    if den.is_some() {
                        return None;
                    }
                    den = Some((**b).clone());
                }
                _ => num.push(t),
            }
        }
        let d = poly(&den?, v)?;
        let n = poly(&simplify(&mul(num)), v)?;
        if d.len() < 2 || d.len() > 3 || n.len() > MAX_DEGREE + 1 {
            return None;
        }
        let (quot, rem) = divide(&n, &d)?;
        let x = Expr::var(v);
        let mut out = vec![self.integ(&from_coeffs(&quot, &x), v)?];
        if rem.iter().any(|c| !c.is_zero()) {
            out.push(over_small(&rem, &d, &x)?);
        }
        Some(add(out))
    }
}

/// (outer(u), g) pairs such that `t` = outer(g).
fn candidates(t: &Expr, v: &str, u: &Expr) -> Vec<(Expr, Expr)> {
    let mut out = Vec::new();
    match t {
        Expr::Pow(b, k) if b.depends_on(v) && !k.depends_on(v) => {
            out.push((Expr::pow(u.clone(), (**k).clone()), (**b).clone()));
            if let Expr::Func(func, a) = &**b {
                out.push((Expr::pow(f(*func, u.clone()), (**k).clone()), (**a).clone()));
            }
        }
        Expr::Pow(c, g) if !c.depends_on(v) => {
            out.push((Expr::pow((**c).clone(), u.clone()), (**g).clone()));
        }
        Expr::Func(func, a) => out.push((f(*func, u.clone()), (**a).clone())),
        _ => {}
    }
    // t itself as the inner function, with outer(u) = u.
    out.push((u.clone(), t.clone()));
    out
}

fn needs_expanding(e: &Expr) -> bool {
    match e {
        Expr::Mul(fs) => fs
            .iter()
            .any(|f| matches!(f, Expr::Add(_)) || needs_expanding(f)),
        Expr::Pow(b, k) => {
            matches!(**b, Expr::Add(_))
                && k.as_rat()
                    .and_then(Q::as_int)
                    .is_some_and(|n| (2..=12).contains(&n))
        }
        _ => false,
    }
}

/// `x^r` for a rational r ≠ −1, possibly times a constant.
fn power_of(p: &Expr, v: &str) -> bool {
    let x = Expr::var(v);
    match p {
        Expr::Pow(b, k) => **b == x && k.as_rat().is_some_and(|r| r != Q::MINUS_ONE),
        Expr::Mul(fs) => {
            fs.iter().filter(|f| f.depends_on(v)).count() == 1
                && fs.iter().all(|f| !f.depends_on(v) || power_of(f, v))
        }
        _ => false,
    }
}

/// ∫ e^(a x + b)·sin(c x + d) and the cosine, with rational a and c:
/// e^(…)(a sin − c cos)/(a² + c²) and e^(…)(a cos + c sin)/(a² + c²).
fn exp_trig(t: &Expr, p: &Expr, v: &str) -> Option<Expr> {
    let Expr::Pow(base, g) = t else { return None };
    if **base != Expr::Const(Constant::E) || !linear(g, v) {
        return None;
    }
    let Expr::Func(func @ (Func::Sin | Func::Cos), h) = p else {
        return None;
    };
    if !linear(h, v) {
        return None;
    }
    let a = simplify(&derivative(g, v)).as_rat()?;
    let c = simplify(&derivative(h, v)).as_rat()?;
    let n = a.mul(a)?.add(c.mul(c)?)?;
    let (sin, cos) = (f(Func::Sin, (**h).clone()), f(Func::Cos, (**h).clone()));
    let inner = match func {
        Func::Sin => add(vec![mul(vec![qx(a), sin]), mul(vec![qx(c.neg()), cos])]),
        _ => add(vec![mul(vec![qx(a), cos]), mul(vec![qx(c), sin])]),
    };
    Some(mul(vec![qx(n.recip()?), t.clone(), inner]))
}

/// `T` integrates to itself up to a constant within two steps: exp, sin, cos, sinh, cosh of
/// a linear argument.
fn cycles(t: &Expr, v: &str) -> bool {
    match t {
        Expr::Pow(c, g) => !c.depends_on(v) && linear(g, v),
        Expr::Func(Func::Sin | Func::Cos | Func::Sinh | Func::Cosh, g) => linear(g, v),
        _ => false,
    }
}

fn is_log_like(t: &Expr, v: &str) -> bool {
    matches!(t, Expr::Func(Func::Ln | Func::Atan | Func::Asin | Func::Acos, a) if a.depends_on(v))
}

fn linear(g: &Expr, v: &str) -> bool {
    g.depends_on(v) && !derivative(g, v).depends_on(v)
}

/// Integrals of elementary forms in the variable itself.
fn table(e: &Expr, v: &str) -> Option<Expr> {
    let x = Expr::var(v);
    let is_x = |a: &Expr| *a == x;
    Some(match e {
        Expr::Var(_) => mul(vec![rat(1, 2), Expr::pow(x, Expr::int(2))]),
        Expr::Pow(b, k) if is_x(b) && !k.depends_on(v) => {
            let n = k.as_rat()?;
            if n == Q::MINUS_ONE {
                ln_abs(x)
            } else {
                let n1 = n.add(Q::ONE)?;
                mul(vec![qx(n1.recip()?), Expr::pow(x, qx(n1))])
            }
        }
        Expr::Pow(c, g) if is_x(g) && !c.depends_on(v) => match &**c {
            Expr::Const(Constant::E) => e.clone(),
            Expr::Rat(q) if !q.is_negative() && !q.is_zero() && !q.is_one() => {
                div(e.clone(), f(Func::Ln, (**c).clone()))
            }
            Expr::Const(Constant::Pi) => div(e.clone(), f(Func::Ln, (**c).clone())),
            _ => return None,
        },
        Expr::Pow(b, k) => {
            let Expr::Func(func, a) = &**b else {
                return quadratic(e, v);
            };
            if !is_x(a) {
                return None;
            }
            let k = k.as_rat()?.as_int()?;
            match (func, k) {
                (Func::Sec, 2) | (Func::Cos, -2) => f(Func::Tan, x),
                (Func::Csc, 2) | (Func::Sin, -2) => Expr::negated(f(Func::Cot, x)),
                (Func::Cosh, -2) => f(Func::Tanh, x),
                (Func::Sin, 2) => add(vec![
                    mul(vec![rat(1, 2), x.clone()]),
                    mul(vec![rat(-1, 4), f(Func::Sin, mul(vec![Expr::int(2), x]))]),
                ]),
                (Func::Cos, 2) => add(vec![
                    mul(vec![rat(1, 2), x.clone()]),
                    mul(vec![rat(1, 4), f(Func::Sin, mul(vec![Expr::int(2), x]))]),
                ]),
                (Func::Tan, 2) => add(vec![f(Func::Tan, x.clone()), Expr::negated(x)]),
                (Func::Ln, 2) => {
                    let l = f(Func::Ln, x.clone());
                    mul(vec![
                        x,
                        add(vec![
                            Expr::pow(l.clone(), Expr::int(2)),
                            mul(vec![Expr::int(-2), l]),
                            Expr::int(2),
                        ]),
                    ])
                }
                _ => return None,
            }
        }
        Expr::Func(func, a) if is_x(a) => {
            let s = |g| f(g, x.clone());
            match func {
                Func::Sin => Expr::negated(s(Func::Cos)),
                Func::Cos => s(Func::Sin),
                Func::Tan => Expr::negated(ln_abs(s(Func::Cos))),
                Func::Cot => ln_abs(s(Func::Sin)),
                Func::Sec => ln_abs(add(vec![s(Func::Sec), s(Func::Tan)])),
                Func::Csc => Expr::negated(ln_abs(add(vec![s(Func::Csc), s(Func::Cot)]))),
                Func::Sinh => s(Func::Cosh),
                Func::Cosh => s(Func::Sinh),
                Func::Tanh => f(Func::Ln, s(Func::Cosh)),
                Func::Exp => s(Func::Exp),
                Func::Ln => add(vec![mul(vec![x.clone(), s(Func::Ln)]), Expr::negated(x)]),
                Func::Asin => add(vec![
                    mul(vec![x.clone(), s(Func::Asin)]),
                    Expr::sqrt(add(vec![
                        Expr::one(),
                        Expr::negated(Expr::pow(x, Expr::int(2))),
                    ])),
                ]),
                Func::Acos => add(vec![
                    mul(vec![x.clone(), s(Func::Acos)]),
                    Expr::negated(Expr::sqrt(add(vec![
                        Expr::one(),
                        Expr::negated(Expr::pow(x, Expr::int(2))),
                    ]))),
                ]),
                Func::Atan => add(vec![
                    mul(vec![x.clone(), s(Func::Atan)]),
                    mul(vec![
                        rat(-1, 2),
                        f(Func::Ln, add(vec![Expr::one(), Expr::pow(x, Expr::int(2))])),
                    ]),
                ]),
                Func::Abs => mul(vec![rat(1, 2), x.clone(), s(Func::Abs)]),
                Func::Erf => add(vec![
                    mul(vec![x.clone(), s(Func::Erf)]),
                    mul(vec![
                        Expr::pow(Expr::Const(Constant::Pi), rat(-1, 2)),
                        Expr::pow(
                            Expr::Const(Constant::E),
                            Expr::negated(Expr::pow(x, Expr::int(2))),
                        ),
                    ]),
                ]),
                Func::Sign | Func::Floor | Func::Ceil => return None,
            }
        }
        _ => return None,
    })
}

/// (a x² + b x + c)^(−1/2) with rational coefficients: asin when a < 0, a logarithm when
/// a > 0.
fn quadratic(e: &Expr, v: &str) -> Option<Expr> {
    let Expr::Pow(b, k) = e else { return None };
    if k.as_rat() != Q::new(-1, 2) {
        return None;
    }
    let c = poly(b, v)?;
    if c.len() != 3 {
        return None;
    }
    let (c0, c1, a) = (c[0], c[1], c[2]);
    let x = Expr::var(v);
    // 2a x + b
    let lin = add(vec![mul(vec![qx(a.mul(Q::int(2))?), x]), qx(c1)]);
    if a.is_negative() {
        // a(x + h)² + k with k > 0: asin((2a x + b)/√(b² − 4ac)) / √(−a).
        let disc = c1.mul(c1)?.sub(a.mul(c0)?.mul(Q::int(4))?)?;
        if disc.is_negative() || disc.is_zero() {
            return None;
        }
        Some(mul(vec![
            Expr::pow(qx(a.neg()), rat(-1, 2)),
            f(
                Func::Asin,
                mul(vec![Expr::negated(lin), Expr::pow(qx(disc), rat(-1, 2))]),
            ),
        ]))
    } else {
        // ln|(2a x + b)/(2√a) + √(a x² + b x + c)| / √a.
        let ra = Expr::sqrt(qx(a));
        Some(mul(vec![
            Expr::recip(ra.clone()),
            ln_abs(add(vec![
                div(lin, mul(vec![Expr::int(2), ra])),
                Expr::sqrt((**b).clone()),
            ])),
        ]))
    }
}

/// Coefficients c₀, c₁, … of a polynomial in `v` with rational coefficients.
fn poly(e: &Expr, v: &str) -> Option<Vec<Q>> {
    let e = expand(e).ok()?;
    let terms = match &e {
        Expr::Add(ts) => ts.clone(),
        other => vec![other.clone()],
    };
    let mut c: Vec<Q> = Vec::new();
    for t in terms {
        let (q, k) = monomial(&t, v)?;
        if k > MAX_DEGREE {
            return None;
        }
        if c.len() <= k {
            c.resize(k + 1, Q::ZERO);
        }
        c[k] = c[k].add(q)?;
    }
    while c.len() > 1 && c.last().is_some_and(|q| q.is_zero()) {
        c.pop();
    }
    if c.is_empty() {
        c.push(Q::ZERO);
    }
    Some(c)
}

fn monomial(t: &Expr, v: &str) -> Option<(Q, usize)> {
    let x = Expr::var(v);
    match t {
        Expr::Rat(q) => Some((*q, 0)),
        Expr::Var(_) if *t == x => Some((Q::ONE, 1)),
        Expr::Pow(b, k) if **b == x => {
            let n = k.as_rat()?.as_int()?;
            (n >= 0).then_some((Q::ONE, n as usize))
        }
        Expr::Mul(fs) => {
            let mut q = Q::ONE;
            let mut deg = 0;
            for f in fs {
                let (a, k) = monomial(f, v)?;
                q = q.mul(a)?;
                deg += k;
            }
            Some((q, deg))
        }
        _ => None,
    }
}

fn from_coeffs(c: &[Q], x: &Expr) -> Expr {
    add(c
        .iter()
        .enumerate()
        .filter(|(_, q)| !q.is_zero())
        .map(|(k, q)| mul(vec![qx(*q), Expr::pow(x.clone(), Expr::int(k as i128))]))
        .collect())
}

/// Polynomial long division: n = quot·d + rem with deg rem < deg d.
fn divide(n: &[Q], d: &[Q]) -> Option<(Vec<Q>, Vec<Q>)> {
    let lead = *d.last()?;
    let mut rem = n.to_vec();
    let dn = d.len() - 1;
    if rem.len() <= dn {
        return Some((vec![Q::ZERO], rem));
    }
    let mut quot = vec![Q::ZERO; rem.len() - dn];
    for i in (0..quot.len()).rev() {
        let q = rem[i + dn].div(lead)?;
        quot[i] = q;
        for (j, dj) in d.iter().enumerate() {
            rem[i + j] = rem[i + j].sub(q.mul(*dj)?)?;
        }
    }
    rem.truncate(dn);
    Some((quot, rem))
}

/// ∫ (r₁ x + r₀)/(d) for linear or quadratic d with rational coefficients.
pub(crate) fn over_small(r: &[Q], d: &[Q], x: &Expr) -> Option<Expr> {
    let r0 = r.first().copied().unwrap_or(Q::ZERO);
    let r1 = r.get(1).copied().unwrap_or(Q::ZERO);
    let dx = from_coeffs(d, x);
    if d.len() == 2 {
        // r₀ / (b x + c)
        return Some(mul(vec![qx(r0.div(d[1])?), ln_abs(dx)]));
    }
    let (c, b, a) = (d[0], d[1], d[2]);
    // r₁x + r₀ = (r₁/2a)(2a x + b) + (r₀ − r₁ b/2a)
    let two_a = a.mul(Q::int(2))?;
    let k_log = r1.div(two_a)?;
    let k_rest = r0.sub(k_log.mul(b)?)?;
    let mut out = Vec::new();
    if !k_log.is_zero() {
        out.push(mul(vec![qx(k_log), ln_abs(dx.clone())]));
    }
    if !k_rest.is_zero() {
        let disc = b.mul(b)?.sub(a.mul(c)?.mul(Q::int(4))?)?;
        let lin = add(vec![mul(vec![qx(two_a), x.clone()]), qx(b)]);
        out.push(mul(vec![
            qx(k_rest),
            if disc.is_zero() {
                // −2/(2a x + b)
                mul(vec![Expr::int(-2), Expr::recip(lin)])
            } else if disc.is_negative() {
                // 2/√(−Δ) · atan((2a x + b)/√(−Δ))
                let s = Expr::sqrt(qx(disc.neg()));
                mul(vec![
                    Expr::int(2),
                    Expr::recip(s.clone()),
                    f(Func::Atan, div(lin, s)),
                ])
            } else {
                // 1/√Δ · ln|(x − r₁)/(x − r₂)| with r = (−b ± √Δ)/2a
                let s = Expr::sqrt(qx(disc));
                let shift = |sign: i128| {
                    add(vec![
                        x.clone(),
                        div(
                            add(vec![qx(b), mul(vec![Expr::int(sign), s.clone()])]),
                            qx(two_a),
                        ),
                    ])
                };
                mul(vec![
                    Expr::recip(s.clone()),
                    ln_abs(div(shift(-1), shift(1))),
                ])
            },
        ]));
    }
    Some(add(out))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;
    use crate::print::to_text;

    fn anti(s: &str) -> Result<Antiderivative> {
        antiderivative(&parse(s).unwrap(), "x")
    }

    /// Every rule family, checked by differentiating back (antiderivative() refuses any
    /// answer that fails that check, so Ok means verified).
    #[test]
    fn covers_the_rule_families() {
        for s in [
            "x^3 - 2x + 5",
            "1/x",
            "sqrt(x)",
            "x^(-3)",
            "e^(3x + 1)",
            "2^x",
            "sin(2x) + cos(x/3)",
            "tan(x)",
            "sec(x)^2",
            "sin(x)^2",
            "x e^(x^2)",
            "sin(x) cos(x)",
            "ln(x)/x",
            "cos(x) e^(sin x)",
            "x/(x^2 + 1)",
            "1/(x^2 + 1)",
            "1/(x^2 + 4x + 13)",
            "1/(x^2 - 1)",
            "(x^3 + 1)/(x + 2)",
            "1/(2x + 3)^2",
            "x^2 e^x",
            "x sin(3x)",
            "x^3 cos(x)",
            "x ln(x)",
            "ln(x)",
            "atan(x)",
            "x atan(x)",
            "1/sqrt(1 - x^2)",
            "1/sqrt(4 - 9x^2)",
            "1/sqrt(x^2 + 1)",
            "(x + 1)^5",
            "x (x + 1)^3",
            "sinh(x) + cosh(2x)",
            "a x^2 + b",
            "abs(x)",
            "sqrt(x) ln(x)",
            "e^x sin(x)",
            "e^(2x) cos(3x + 1)",
        ] {
            let r = anti(s).unwrap_or_else(|e| panic!("{s}: {e:?}"));
            assert!(
                !to_text(&r.expr).contains('#'),
                "{s} leaked the substitution variable"
            );
        }
    }

    #[test]
    fn exact_forms() {
        let t = |s: &str| to_text(&anti(s).unwrap().expr);
        assert_eq!(t("3x^2"), "x^3");
        assert_eq!(t("1/x"), "ln(abs(x))");
        assert_eq!(t("1/(x^2 + 1)"), "atan(x)");
        assert_eq!(t("x/(x^2 + 1)"), "ln(x^2 + 1)/2");
    }

    #[test]
    fn refuses_what_it_cannot_do() {
        for s in ["e^(x^2)", "sin(x)/x", "x^x", "floor(x)", "sqrt(1 + x^3)"] {
            let e = anti(s).unwrap_err();
            assert_eq!(e.kind, ErrorKind::Unsupported, "{s}");
        }
    }

    /// Rational functions past the small-denominator rule go to `ratint`; Ok means the
    /// answer differentiated back to the integrand.
    #[test]
    fn integrates_rational_functions_completely() {
        for s in [
            "1/(x^3 + 1)",
            "x/(x^3 - 1)",
            "1/(x^2 - 1)^2",
            "1/(x (x + 1) (x + 2))",
            "1/(x^2 + 2x + 5)^2",
            "(x^4 + 3)/(x^3 - x)",
            "1/((x - 1)^3 (x + 2))",
            "1/(x^6 - 1)",
            "x^2/(x^4 - 5x^2 + 4)",
            "1/(x^2 + 1)^3",
            "(3x^2 + 1)/((x^3 + x + 1)(x^3 + x + 2))",
            "(x^6 + 1)/(x^3 (x^2 + 4)^2)",
            "4/((x^2 + 2)(x^3 - 2x)^2)",
            "1/((x^2 + 2)(x^2 + 3)(x^2 + 5)(x^2 + 7)(x^2 + 11)(x^2 + 13))",
            "(x^3 + 2x^2 + 2x + 4)/((x^2 + 4)(x^2 + x + 5)(x - 3)^2)",
            "(-1 - x - 2x^2)/((x^2 + 2x - 1)(x^3 - x))",
        ] {
            anti(s).unwrap_or_else(|e| panic!("{s}: {e:?}"));
        }
    }

    /// The answer would need roots of an irreducible cubic or quartic: refused, not guessed.
    #[test]
    fn refuses_rational_functions_needing_algebraic_numbers() {
        for s in ["1/(x^3 - 2)", "1/(x^3 + x + 1)", "1/(x^4 + 1)"] {
            assert_eq!(anti(s).unwrap_err().kind, ErrorKind::Unsupported, "{s}");
        }
    }

    #[test]
    fn marks_log_abs() {
        assert!(anti("1/x").unwrap().uses_log_abs);
        assert!(!anti("x^2").unwrap().uses_log_abs);
    }
}
