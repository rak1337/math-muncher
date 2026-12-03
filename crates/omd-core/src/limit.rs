//! Symbolic limits. Every limit is reduced to a one-sided limit at 0⁺: x → a⁺ becomes
//! x = a + t, x → a⁻ becomes x = a − t, and x → ±∞ becomes x = ±1/t. Sums, products,
//! powers and functions are taken apart by continuity; 0/0 and ∞/∞ go to L'Hôpital;
//! 0·∞ and ∞ − ∞ are rewritten as quotients first. What those rules cannot settle goes to
//! Gruntz's algorithm ([`crate::gruntz`]).
//!
//! The answer is exact. It is then compared with the function sampled near the point; a
//! disagreement refuses the answer rather than returning it, and a function with no
//! samples on the requested side is undefined there.

use crate::calculus::derivative;
use crate::error::{Error, ErrorKind, Result};
use crate::eval::Program;
use crate::expr::{Expr, Func};
use crate::gruntz;
use crate::print::to_text;
use crate::rational::Q;
use crate::simplify::simplify;

const MAX_STEPS: usize = 3000;
const MAX_DEPTH: usize = 40;
const MAX_NODES: usize = 4000;
/// L'Hôpital rounds in one quotient chain.
const MAX_ROUNDS: usize = 8;
/// Derivatives tried when deciding the sign of something that tends to 0.
const MAX_SIGN_ORDER: usize = 6;
/// The variable that tends to 0⁺. `#` cannot appear in parsed input.
const T: &str = "#t";

#[derive(Clone, Debug, PartialEq)]
pub enum Point {
    Finite(Expr),
    PosInf,
    NegInf,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Side {
    Both,
    Left,
    Right,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Lim {
    /// A finite value with no variables.
    Val(Expr),
    PosInf,
    NegInf,
}

impl Lim {
    pub fn approx(&self) -> f64 {
        match self {
            Lim::Val(e) => approx(e),
            Lim::PosInf => f64::INFINITY,
            Lim::NegInf => f64::NEG_INFINITY,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Check {
    /// Samples approaching the point agree with the answer.
    Numerical,
    /// Samples near the point overflowed or cancelled, so nothing was compared.
    None,
}

#[derive(Clone, Debug)]
pub struct Limit {
    /// The limit, or `None` when the one-sided limits differ.
    pub limit: Option<Lim>,
    /// Both one-sided limits, for a two-sided request at a finite point.
    pub sides: Option<(Lim, Lim)>,
    pub check: Check,
}

pub fn limit(e: &Expr, v: &str, at: &Point, side: Side) -> Result<Limit> {
    if let Some(other) = e.variables().into_iter().find(|w| w != v) {
        return Err(Error::invalid(format!(
            "The expression has a second variable, \"{other}\"; a limit takes one"
        )));
    }
    if let Point::Finite(a) = at
        && (!a.variables().is_empty() || !approx(a).is_finite())
    {
        return Err(Error::invalid("The limit point must be a finite constant"));
    }
    let e = rewrite_trig(&simplify(e));
    let one = |s: i128| -> Result<(Lim, Check)> {
        let t = Expr::var(T);
        let x = match at {
            Point::Finite(a) => Expr::Add(vec![a.clone(), Expr::Mul(vec![Expr::int(s), t])]),
            _ => Expr::Mul(vec![Expr::int(s), Expr::recip(t)]),
        };
        let g = simplify(&pull(&simplify(&e.substitute(v, &x))));
        let mut ctx = Ctx { steps: 0, depth: 0 };
        let found = match ctx.lim(&g) {
            Ok(l) => l,
            Err(err) if err.kind == ErrorKind::Undefined => {
                return Err(Error::undefined(format!(
                    "The expression is undefined {}",
                    place(at, s)
                )));
            }
            // The rules gave up: t = 1/x turns this into a limit at +∞ for Gruntz.
            Err(err) => {
                let big = Expr::var(gruntz::X);
                let x = match at {
                    Point::Finite(a) => Expr::Add(vec![
                        a.clone(),
                        Expr::Mul(vec![Expr::int(s), Expr::recip(big)]),
                    ]),
                    _ => Expr::Mul(vec![Expr::int(s), big]),
                };
                gruntz::limit(&e.substitute(v, &x)).ok_or(err)?
            }
        };
        let check = cross_check(&g, &found, at, s)?;
        Ok((found, check))
    };
    match (at, side) {
        (Point::PosInf, _) => one(1).map(single),
        (Point::NegInf, _) => one(-1).map(single),
        (_, Side::Right) => one(1).map(single),
        (_, Side::Left) => one(-1).map(single),
        (Point::Finite(_), Side::Both) => {
            let (left, cl) = one(-1).map_err(|err| two_sided_hint(err, "right"))?;
            let (right, cr) = one(1).map_err(|err| two_sided_hint(err, "left"))?;
            let check = if cl == Check::Numerical && cr == Check::Numerical {
                Check::Numerical
            } else {
                Check::None
            };
            Ok(Limit {
                limit: same(&left, &right).then(|| left.clone()),
                sides: Some((left, right)),
                check,
            })
        }
    }
}

fn single((l, check): (Lim, Check)) -> Limit {
    Limit {
        limit: Some(l),
        sides: None,
        check,
    }
}

fn two_sided_hint(err: Error, other: &str) -> Error {
    if err.kind == ErrorKind::Undefined {
        Error::undefined(format!(
            "{}. Ask for the {other}-hand limit with \"side\": \"{other}\".",
            err.message
        ))
    } else {
        err
    }
}

fn place(at: &Point, s: i128) -> String {
    match at {
        Point::Finite(a) => format!(
            "to the {} of {}",
            if s > 0 { "right" } else { "left" },
            to_text(a)
        ),
        Point::PosInf => "for large positive values".into(),
        Point::NegInf => "for large negative values".into(),
    }
}

fn same(a: &Lim, b: &Lim) -> bool {
    match (a, b) {
        (Lim::Val(x), Lim::Val(y)) => {
            x == y || {
                let (p, q) = (approx(x), approx(y));
                (p - q).abs() <= 1e-12 * (1.0 + p.abs().max(q.abs()))
            }
        }
        _ => a == b,
    }
}

fn approx(e: &Expr) -> f64 {
    Program::compile(&simplify(e), &[])
        .map(|p| p.eval(&[]))
        .unwrap_or(f64::NAN)
}

/// tan, sec, csc and cot as quotients of sin and cos, so their poles are 1/0.
fn rewrite_trig(e: &Expr) -> Expr {
    let r = rewrite_trig;
    match e {
        Expr::Func(f, a) => {
            let a = r(a);
            let (sin, cos) = (
                Expr::func(Func::Sin, a.clone()),
                Expr::func(Func::Cos, a.clone()),
            );
            match f {
                Func::Tan => Expr::Mul(vec![sin, Expr::recip(cos)]),
                Func::Sec => Expr::recip(cos),
                Func::Csc => Expr::recip(sin),
                Func::Cot => Expr::Mul(vec![cos, Expr::recip(sin)]),
                _ => Expr::func(*f, a),
            }
        }
        Expr::Add(xs) => Expr::Add(xs.iter().map(r).collect()),
        Expr::Mul(xs) => Expr::Mul(xs.iter().map(r).collect()),
        Expr::Pow(b, k) => Expr::pow(r(b), r(k)),
        other => other.clone(),
    }
}

fn unsupported(message: impl Into<String>) -> Error {
    Error::new(ErrorKind::Unsupported, message)
}

fn undefined() -> Error {
    Error::undefined("undefined")
}

struct Ctx {
    steps: usize,
    depth: usize,
}

impl Ctx {
    /// The limit of `g` as `#t` → 0⁺.
    fn lim(&mut self, g: &Expr) -> Result<Lim> {
        self.steps += 1;
        if self.steps > MAX_STEPS || self.depth > MAX_DEPTH {
            return Err(Error::budget(format!(
                "The limit needed more than {MAX_STEPS} steps"
            )));
        }
        if g.node_count() > MAX_NODES {
            return Err(Error::budget("The expressions grew too large"));
        }
        self.depth += 1;
        let out = self.lim_inner(g);
        self.depth -= 1;
        out
    }

    fn lim_inner(&mut self, g: &Expr) -> Result<Lim> {
        if !g.depends_on(T) {
            return val(g.clone());
        }
        match g {
            Expr::Var(_) => Ok(Lim::Val(Expr::zero())),
            Expr::Add(ts) => self.sum(ts),
            Expr::Mul(fs) => self.product(fs),
            Expr::Pow(b, k) => self.power(b, k),
            Expr::Func(f, a) => self.function(*f, a),
            _ => Err(unsupported("This expression is not supported in limits")),
        }
    }

    fn sum(&mut self, ts: &[Expr]) -> Result<Lim> {
        let (mut pos, mut neg, mut finite) = (false, false, Vec::new());
        for t in ts {
            match self.lim(t)? {
                Lim::Val(v) => finite.push(v),
                Lim::PosInf => pos = true,
                Lim::NegInf => neg = true,
            }
        }
        match (pos, neg) {
            (true, true) => self.together(ts),
            (true, false) => Ok(Lim::PosInf),
            (false, true) => Ok(Lim::NegInf),
            _ => val(Expr::Add(finite)),
        }
    }

    /// ∞ − ∞: put the terms over a common denominator.
    fn together(&mut self, ts: &[Expr]) -> Result<Lim> {
        let (num, den) = over(&Expr::Add(ts.to_vec()));
        if den.is_one() {
            return Err(unsupported(
                "An ∞ − ∞ form with no common denominator is not supported",
            ));
        }
        self.quotient(&num, &den, 0)
    }

    fn product(&mut self, fs: &[Expr]) -> Result<Lim> {
        let (n, d) = split(&Expr::Mul(fs.to_vec()));
        if !d.is_one() {
            return self.quotient(&n, &d, 0);
        }
        let mut zeros = Vec::new();
        let mut infs = Vec::new();
        let mut rest = Vec::new();
        let mut sign = 1;
        for f in fs {
            match self.lim(f)? {
                Lim::Val(v) if is_zero(&v)? => zeros.push(f.clone()),
                Lim::Val(v) => {
                    sign *= sign_of(&v);
                    rest.push(v);
                }
                l => {
                    sign *= if l == Lim::PosInf { 1 } else { -1 };
                    infs.push(f.clone());
                }
            }
        }
        match (zeros.is_empty(), infs.is_empty()) {
            (true, true) => val(Expr::Mul(rest)),
            (false, true) => Ok(Lim::Val(Expr::zero())),
            (true, false) => Ok(if sign > 0 { Lim::PosInf } else { Lim::NegInf }),
            (false, false) => {
                // 0·∞: try ∞/(1/0) first (ln t / t⁻¹ differentiates well), then 0/(1/∞).
                let z = Expr::Mul(zeros);
                let i = Expr::Mul(infs);
                let c = Expr::Mul(rest);
                let first = self.quotient(&i, &simplify(&Expr::recip(z.clone())), 0);
                let l = match first {
                    Ok(l) => l,
                    Err(e) if e.kind == ErrorKind::Undefined => return Err(e),
                    Err(_) => self.quotient(&z, &simplify(&Expr::recip(i)), 0)?,
                };
                scale(l, &c)
            }
        }
    }

    fn power(&mut self, b: &Expr, k: &Expr) -> Result<Lim> {
        if !k.depends_on(T) {
            let kv = approx(k);
            if kv < 0.0 {
                let pos = simplify(&Expr::pow(b.clone(), Expr::negated(k.clone())));
                return self.quotient(&Expr::one(), &pos, 0);
            }
            return match self.lim(b)? {
                Lim::Val(v) if is_zero(&v)? => {
                    if !odd_root(k) && self.sign_near(b)? < 0 {
                        return Err(undefined());
                    }
                    Ok(Lim::Val(Expr::zero()))
                }
                Lim::Val(v) => val(Expr::pow(v, k.clone())),
                Lim::PosInf => Ok(Lim::PosInf),
                Lim::NegInf => match k.as_rat() {
                    Some(q) if q.is_int() && q.numer() % 2 == 0 => Ok(Lim::PosInf),
                    Some(q) if odd_root(k) && q.numer() % 2 != 0 => Ok(Lim::NegInf),
                    Some(_) => Ok(Lim::PosInf),
                    None => Err(undefined()),
                },
            };
        }
        if !b.depends_on(T) {
            let c = approx(b);
            if c.is_nan() || c <= 0.0 {
                return Err(undefined());
            }
            return Ok(match self.lim(k)? {
                Lim::Val(w) => val(Expr::pow(b.clone(), w))?,
                _ if c == 1.0 => Lim::Val(Expr::one()),
                Lim::PosInf if c > 1.0 => Lim::PosInf,
                Lim::NegInf if c < 1.0 => Lim::PosInf,
                _ => Lim::Val(Expr::zero()),
            });
        }
        // f^g = e^(g·ln f): 1^∞, 0^0 and ∞^0 all become a product.
        let log = simplify(&Expr::Mul(vec![k.clone(), Expr::func(Func::Ln, b.clone())]));
        Ok(match self.lim(&log)? {
            Lim::Val(w) => val(Expr::pow(Expr::Const(crate::expr::Constant::E), w))?,
            Lim::PosInf => Lim::PosInf,
            Lim::NegInf => Lim::Val(Expr::zero()),
        })
    }

    fn function(&mut self, f: Func, a: &Expr) -> Result<Lim> {
        let la = self.lim(a)?;
        let v = match la {
            Lim::Val(v) => v,
            inf => return at_infinity(f, inf == Lim::PosInf),
        };
        let x = approx(&v);
        match f {
            Func::Ln if is_zero(&v)? => {
                if self.sign_near(a)? > 0 {
                    Ok(Lim::NegInf)
                } else {
                    Err(undefined())
                }
            }
            Func::Sign if is_zero(&v)? => Ok(Lim::Val(Expr::int(self.sign_near(a)?))),
            Func::Floor | Func::Ceil if x.fract() == 0.0 && v.as_rat().is_some() => {
                let n = x as i128;
                let gap = simplify(&Expr::Add(vec![a.clone(), Expr::int(-n)]));
                let above = self.sign_near(&gap)? > 0;
                Ok(Lim::Val(Expr::int(match (f, above) {
                    (Func::Floor, true) | (Func::Ceil, false) => n,
                    (Func::Floor, false) => n - 1,
                    _ => n + 1,
                })))
            }
            _ => val(Expr::func(f, v)),
        }
    }

    /// n/d as t → 0⁺.
    fn quotient(&mut self, n: &Expr, d: &Expr, rounds: usize) -> Result<Lim> {
        let ld = self.lim(d)?;
        let ln = self.lim(n)?;
        let inf_sign = |l: &Lim| if *l == Lim::PosInf { 1 } else { -1 };
        match (&ln, &ld) {
            (_, Lim::Val(dv)) if !is_zero(dv)? => match ln {
                Lim::Val(nv) => val(Expr::Mul(vec![nv, Expr::recip(dv.clone())])),
                l => Ok(signed(inf_sign(&l) * sign_of(dv))),
            },
            (Lim::Val(nv), Lim::Val(_)) if !is_zero(nv)? => {
                Ok(signed(sign_of(nv) * self.sign_near(d)?))
            }
            (Lim::PosInf | Lim::NegInf, Lim::Val(_)) => {
                Ok(signed(inf_sign(&ln) * self.sign_near(d)?))
            }
            (Lim::Val(_), Lim::PosInf | Lim::NegInf) => Ok(Lim::Val(Expr::zero())),
            // 0/0 and ∞/∞.
            _ => {
                if rounds >= MAX_ROUNDS {
                    return Err(unsupported(format!(
                        "L'Hôpital's rule did not settle in {MAX_ROUNDS} rounds"
                    )));
                }
                // First clear fractions inside the numerator and denominator:
                // (3/t² + 1/t)/(2/t² − 5) becomes (3 + t)/(2 − 5t²).
                let sums = matches!(n, Expr::Add(_)) || matches!(d, Expr::Add(_));
                let ((a, b), (c, e)) = (over(n), over(d));
                if sums && (!b.is_one() || !e.is_one()) {
                    let (n1, d1) = split(&simplify(&Expr::Mul(vec![
                        a,
                        e,
                        Expr::recip(Expr::Mul(vec![b, c])),
                    ])));
                    if (&n1, &d1) != (n, d) {
                        return self.quotient(&n1, &d1, rounds + 1);
                    }
                }
                // 0/0 with a vanishing exponential on top: t·e^(−1/t)/t² becomes
                // t/(t²·e^(1/t)), which L'Hôpital can finish.
                if ln == Lim::Val(Expr::zero()) {
                    let fs = match n {
                        Expr::Mul(fs) => fs.clone(),
                        other => vec![other.clone()],
                    };
                    let (exps, keep): (Vec<Expr>, Vec<Expr>) = fs.into_iter().partition(
                        |f| matches!(f, Expr::Pow(c, g) if !c.depends_on(T) && g.depends_on(T)),
                    );
                    if !exps.is_empty() {
                        let mut den = vec![d.clone()];
                        den.extend(exps.into_iter().map(|f| match f {
                            Expr::Pow(c, g) => Expr::pow(*c, Expr::negated(*g)),
                            other => other,
                        }));
                        return self.quotient(
                            &simplify(&Expr::Mul(keep)),
                            &simplify(&Expr::Mul(den)),
                            rounds + 1,
                        );
                    }
                }
                let (n1, d1) = (derivative(n, T), derivative(d, T));
                // Cancel what the derivatives share before the next round.
                let (n1, d1) = split(&simplify(&Expr::Mul(vec![n1, Expr::recip(d1)])));
                self.quotient(&n1, &d1, rounds + 1)
            }
        }
    }

    /// The sign of `h` just to the right of 0, given that h → 0 there: the sign of the
    /// first derivative whose limit is not 0 (by the mean value theorem).
    fn sign_near(&mut self, h: &Expr) -> Result<i128> {
        let mut h = h.clone();
        for _ in 0..MAX_SIGN_ORDER {
            h = derivative(&h, T);
            match self.lim(&h)? {
                Lim::PosInf => return Ok(1),
                Lim::NegInf => return Ok(-1),
                Lim::Val(v) if !is_zero(&v)? => return Ok(sign_of(&v)),
                Lim::Val(_) => {}
            }
        }
        Err(unsupported(
            "Could not decide which side of 0 the expression approaches from",
        ))
    }
}

fn signed(s: i128) -> Lim {
    if s > 0 { Lim::PosInf } else { Lim::NegInf }
}

fn scale(l: Lim, c: &Expr) -> Result<Lim> {
    Ok(match l {
        Lim::Val(v) => val(Expr::Mul(vec![c.clone(), v]))?,
        inf if sign_of(c) > 0 => inf,
        Lim::PosInf => Lim::NegInf,
        _ => Lim::PosInf,
    })
}

/// A constant value, simplified; undefined when it does not evaluate to a finite number.
fn val(e: Expr) -> Result<Lim> {
    let e = simplify(&e);
    if approx(&e).is_finite() {
        Ok(Lim::Val(e))
    } else {
        Err(undefined())
    }
}

fn is_zero(e: &Expr) -> Result<bool> {
    if e.is_zero() {
        return Ok(true);
    }
    let x = approx(e);
    if x.abs() < 1e-12 {
        return Err(unsupported(format!(
            "Could not decide whether {} is exactly 0",
            to_text(e)
        )));
    }
    Ok(false)
}

fn sign_of(e: &Expr) -> i128 {
    if approx(e) < 0.0 { -1 } else { 1 }
}

/// k = p/q with q odd, so b^k is defined for negative b.
fn odd_root(k: &Expr) -> bool {
    k.as_rat().is_some_and(|q: Q| q.denom() % 2 != 0)
}

/// The factors with negative rational exponents, as a denominator.
fn split(e: &Expr) -> (Expr, Expr) {
    let fs = match e {
        Expr::Mul(fs) => fs.clone(),
        other => vec![other.clone()],
    };
    let mut n = Vec::new();
    let mut d = Vec::new();
    for f in fs {
        match &f {
            Expr::Pow(b, k) if k.as_rat().is_some_and(|q| q.is_negative()) => {
                d.push(simplify(&Expr::pow(
                    (**b).clone(),
                    Expr::negated((**k).clone()),
                )));
            }
            _ => n.push(f),
        }
    }
    let wrap = |xs: Vec<Expr>| match xs.len() {
        0 => Expr::one(),
        1 => xs.into_iter().next().expect("one"),
        _ => Expr::Mul(xs),
    };
    (wrap(n), wrap(d))
}

/// (t⁻² + t⁻¹)^(1/2) → t⁻¹·(1 + t)^(1/2): takes the dominant power of t out of a root
/// of a sum. Valid because t > 0.
fn pull(e: &Expr) -> Expr {
    match e {
        Expr::Pow(b, k) => {
            let b = pull(b);
            let k = pull(k);
            if let (Expr::Add(ts), Some(q)) = (&b, k.as_rat())
                && !q.is_int()
            {
                let m = ts
                    .iter()
                    .filter_map(neg_power)
                    .max_by(|a, b| a.to_f64().total_cmp(&b.to_f64()));
                if let Some(m) = m {
                    let tm = Expr::pow(Expr::var(T), Expr::Rat(m));
                    let inner = simplify(&Expr::Mul(vec![b.clone(), tm]));
                    let inner = crate::simplify::expand(&inner).unwrap_or(inner);
                    if let Some(out) = m.mul(q).map(|p| {
                        Expr::Mul(vec![
                            Expr::pow(Expr::var(T), Expr::Rat(p.neg())),
                            Expr::pow(inner, k.clone()),
                        ])
                    }) {
                        return out;
                    }
                }
            }
            Expr::pow(b, k)
        }
        Expr::Func(f, a) => Expr::func(*f, pull(a)),
        Expr::Add(xs) => Expr::Add(xs.iter().map(pull).collect()),
        Expr::Mul(xs) => Expr::Mul(xs.iter().map(pull).collect()),
        other => other.clone(),
    }
}

/// m when a term has the factor t^(−m) with m > 0.
fn neg_power(term: &Expr) -> Option<Q> {
    let fs = match term {
        Expr::Mul(fs) => fs.as_slice(),
        other => std::slice::from_ref(other),
    };
    fs.iter().find_map(|f| match f {
        Expr::Pow(b, k) if **b == Expr::var(T) => {
            k.as_rat().filter(|q| q.is_negative()).map(|q| q.neg())
        }
        _ => None,
    })
}

/// A sum over a common denominator, as (numerator, denominator).
fn over(e: &Expr) -> (Expr, Expr) {
    let Expr::Add(ts) = e else { return split(e) };
    let parts: Vec<(Expr, Expr)> = ts.iter().map(split).collect();
    if parts.iter().all(|(_, d)| d.is_one()) {
        return (e.clone(), Expr::one());
    }
    let num = parts
        .iter()
        .enumerate()
        .map(|(i, (n, _))| {
            let mut term = vec![n.clone()];
            term.extend(
                parts
                    .iter()
                    .enumerate()
                    .filter(|&(j, _)| j != i)
                    .map(|(_, (_, d))| d.clone()),
            );
            Expr::Mul(term)
        })
        .collect();
    let den = Expr::Mul(parts.into_iter().map(|(_, d)| d).collect());
    (simplify(&Expr::Add(num)), simplify(&den))
}

fn at_infinity(f: Func, pos: bool) -> Result<Lim> {
    use crate::expr::Constant::Pi;
    let pm = |e: Expr| Ok(Lim::Val(if pos { e } else { simplify(&Expr::negated(e)) }));
    let inf = Ok(if pos { Lim::PosInf } else { Lim::NegInf });
    match f {
        Func::Exp => Ok(if pos {
            Lim::PosInf
        } else {
            Lim::Val(Expr::zero())
        }),
        Func::Ln if pos => Ok(Lim::PosInf),
        Func::Atan => pm(Expr::Mul(vec![
            Expr::Rat(Q::new(1, 2).expect("half")),
            Expr::Const(Pi),
        ])),
        Func::Tanh | Func::Erf | Func::Sign => pm(Expr::one()),
        Func::Sinh | Func::Floor | Func::Ceil => inf,
        Func::Cosh | Func::Abs => Ok(Lim::PosInf),
        Func::Sin | Func::Cos => Err(unsupported(format!(
            "{} oscillates without settling, so this limit is not supported",
            f.name()
        ))),
        _ => Err(undefined()),
    }
}

/// The value of `e` at t, or `None` when some part of it is outside its real domain, like
/// the logarithm of a negative number. An overflow is `Some(NaN)`.
fn leaves_domain(e: &Expr, t: f64) -> Option<f64> {
    let all = |xs: &[Expr]| {
        xs.iter()
            .map(|x| leaves_domain(x, t))
            .collect::<Option<Vec<f64>>>()
    };
    Some(match e {
        Expr::Add(xs) => all(xs)?.iter().sum(),
        Expr::Mul(xs) => all(xs)?.iter().product(),
        Expr::Pow(b, k) => {
            let x = leaves_domain(b, t)?;
            leaves_domain(k, t)?;
            let y = at(e, t);
            if x < 0.0 && y.is_nan() && !k.depends_on(T) {
                return None;
            }
            y
        }
        Expr::Func(f, a) => {
            let x = leaves_domain(a, t)?;
            let outside = match f {
                Func::Ln => x < 0.0,
                Func::Asin | Func::Acos => x.abs() > 1.0,
                _ => false,
            };
            if outside {
                return None;
            }
            f.apply(x)
        }
        other => at(other, t),
    })
}

fn at(e: &Expr, t: f64) -> f64 {
    Program::compile(e, &[T.to_string()])
        .map(|p| p.eval(&[t]))
        .unwrap_or(f64::NAN)
}

/// Samples the function as t → 0⁺ and compares them with the answer.
fn cross_check(g: &Expr, l: &Lim, at: &Point, s: i128) -> Result<Check> {
    let program = Program::compile(g, &[T.to_string()])?;
    let ys: Vec<f64> = (2..=9).map(|k| program.eval(&[10f64.powi(-k)])).collect();
    // Undefined at every sample close to the point: the side is outside the domain.
    // NaN alone is not enough, because ∞ − ∞ and ∞/∞ from overflow are NaN too.
    if ys[2..].iter().all(|y| y.is_nan())
        && (4..=9).any(|k| leaves_domain(g, 10f64.powi(-k)).is_none())
    {
        return Err(Error::undefined(format!(
            "The expression is undefined {}",
            place(at, s)
        )));
    }
    let finite: Vec<f64> = ys.iter().copied().filter(|y| y.is_finite()).collect();
    if finite.len() < 3 {
        return Ok(Check::None);
    }
    let agrees = match l {
        Lim::Val(v) => {
            let target = approx(v);
            let errs: Vec<f64> = finite.iter().map(|y| (y - target).abs()).collect();
            let tiny = 1e-7 * (1.0 + target.abs());
            let best = errs[1..].iter().copied().fold(f64::INFINITY, f64::min);
            errs[0] <= tiny || best <= tiny || best <= 0.5 * errs[0]
        }
        inf => {
            let sign = if *inf == Lim::PosInf { 1.0 } else { -1.0 };
            let biggest = ys
                .iter()
                .copied()
                .filter(|y| !y.is_nan())
                .fold(0.0f64, |m, y| if y.abs() > m.abs() { y } else { m });
            biggest.signum() == sign && biggest.abs() >= 2.0 * finite[0].abs()
        }
    };
    if agrees {
        Ok(Check::Numerical)
    } else {
        Err(unsupported(
            "The symbolic limit did not agree with samples near the point, so it is withheld",
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;

    fn lim(s: &str, at: &str, side: Side) -> Result<Limit> {
        let at = match at {
            "inf" => Point::PosInf,
            "-inf" => Point::NegInf,
            a => Point::Finite(parse(a).unwrap()),
        };
        limit(&parse(s).unwrap(), "x", &at, side)
    }

    fn value(s: &str, at: &str) -> String {
        match lim(s, at, Side::Both)
            .unwrap_or_else(|e| panic!("{s}: {e:?}"))
            .limit
        {
            Some(Lim::Val(v)) => to_text(&v),
            Some(Lim::PosInf) => "inf".into(),
            Some(Lim::NegInf) => "-inf".into(),
            None => "none".into(),
        }
    }

    #[test]
    fn classic_limits() {
        for (s, at, want) in [
            ("sin(x)/x", "0", "1"),
            ("(1 - cos x)/x^2", "0", "1/2"),
            ("(x^2 - 1)/(x - 1)", "1", "2"),
            ("(e^x - 1)/x", "0", "1"),
            ("(x - sin x)/x^3", "0", "1/6"),
            ("(1 + 1/x)^x", "inf", "e"),
            ("(3x^2 + x)/(2x^2 - 5)", "inf", "3/2"),
            ("1/x^2", "0", "inf"),
            ("ln(x)/x", "inf", "0"),
            ("e^x/x^3", "inf", "inf"),
            ("x e^x", "-inf", "0"),
            ("atan(x)", "-inf", "-pi/2"),
            ("1/x - 1/sin(x)", "0", "0"),
            ("tan(x)/x", "0", "1"),
            ("x^2 + 3", "2", "7"),
            ("1/x", "0", "none"),
            ("abs(x)/x", "0", "none"),
            ("floor(x)", "2", "none"),
            ("sqrt(x^2 + x) - x", "inf", "1/2"),
        ] {
            assert_eq!(value(s, at), want, "lim {s} at {at}");
        }
    }

    /// Left to Gruntz by the rules. The last three overflow f64 near infinity, which must
    /// not be mistaken for leaving the domain.
    #[test]
    fn exponentials_and_overflow() {
        for (s, want) in [
            ("x - ln(e^x + 1)", "0"),
            ("e^(x + e^(-x)) - e^x", "1"),
            (
                "(e^(x e^(-x)/(e^(-x) + e^(-2x^2/(x + 1)))) - e^x)/x",
                "-e^2",
            ),
            ("e^x/x^100", "inf"),
            ("(x + 1)^100/x^100", "1"),
            ("(x + 1)^x/x^x", "e"),
        ] {
            assert_eq!(value(s, "inf"), want, "{s}");
        }
    }

    #[test]
    fn one_sided_and_domains() {
        let r = lim("1/x", "0", Side::Both).unwrap();
        assert_eq!(r.sides, Some((Lim::NegInf, Lim::PosInf)));
        let r = lim("floor(x)", "2", Side::Left).unwrap();
        assert_eq!(r.limit, Some(Lim::Val(Expr::int(1))));
        for (s, want) in [("x ln x", Expr::zero()), ("x^x", Expr::one())] {
            assert_eq!(
                lim(s, "0", Side::Right).unwrap().limit,
                Some(Lim::Val(want)),
                "{s}"
            );
        }
        let r = lim("sqrt(x)", "0", Side::Right).unwrap();
        assert_eq!(r.limit, Some(Lim::Val(Expr::zero())));
        // Two-sided at the edge of the domain, and outside it entirely.
        assert_eq!(
            lim("sqrt(x)", "0", Side::Both).unwrap_err().kind,
            ErrorKind::Undefined
        );
        assert_eq!(
            lim("ln(x)", "0", Side::Left).unwrap_err().kind,
            ErrorKind::Undefined
        );
        assert_eq!(
            lim("ln(x)", "-inf", Side::Both).unwrap_err().kind,
            ErrorKind::Undefined
        );
    }

    #[test]
    fn refuses_what_it_cannot_settle() {
        for (s, at) in [("sin(x)", "inf"), ("sin(1/x)", "0"), ("x sin(1/x)", "0")] {
            assert_eq!(
                lim(s, at, Side::Both).unwrap_err().kind,
                ErrorKind::Unsupported,
                "{s}"
            );
        }
        assert_eq!(
            lim("a x", "0", Side::Both).unwrap_err().kind,
            ErrorKind::Invalid
        );
    }
}
