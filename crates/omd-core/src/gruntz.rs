//! Limits at +∞ of exp-log expressions, by Gruntz's algorithm (D. Gruntz, *On Computing
//! Limits in a Symbolic Manipulation System*, ETH Zürich, 1996).
//!
//! 1. Find the most rapidly varying subexpression: `f` outgrows `g` when ln|f|/ln|g| → ±∞.
//!    If that is `x` itself, replace x by eˣ everywhere, which leaves the limit unchanged.
//! 2. With that subexpression written as ω = e^(−H), H → +∞, expand the whole expression as
//!    a series in ω whose coefficients vary more slowly than ω.
//! 3. The leading term c·ω^k decides: k > 0 gives 0, k < 0 gives ±∞ by the sign of c, and
//!    k = 0 leaves the limit of c, which is a simpler problem of the same kind.
//!
//! The method depends on knowing when a coefficient is exactly 0. A coefficient that does
//! not simplify to 0 but is numerically indistinguishable from it stops the search, so an
//! undecided cancellation is a refusal and never an answer.

use crate::calculus::derivative;
use crate::eval::Program;
use crate::expr::{Constant, Expr, Func};
use crate::limit::Lim;
use crate::rational::Q;
use crate::simplify::{expand, simplify};

/// The variable that tends to +∞. `#` cannot appear in parsed input.
pub const X: &str = "#x";
const U: &str = "#v";
const MAX_STEPS: usize = 6000;
const MAX_DEPTH: usize = 60;
const MAX_NODES: usize = 1500;
const MAX_TERMS: usize = 60;
/// Terms kept in each infinite expansion; more are used only after a full cancellation.
const ORDERS: [usize; 4] = [2, 4, 7, 11];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Stop {
    /// Every known term cancelled: expand further.
    More,
    /// Outside the method, or over budget.
    Refuse,
}

type Res<T> = Result<T, Stop>;

/// The most rapidly varying element found so far.
#[derive(Clone, Debug, PartialEq)]
enum Rep {
    X,
    /// e^s with s → ±∞.
    Exp(Expr),
}

/// Σ c·ω^k in ascending k with nonzero c, plus O(ω^o) when `o` is set.
#[derive(Clone, Debug)]
struct Series {
    t: Vec<(Q, Expr)>,
    o: Option<Q>,
}

struct Ctx {
    steps: usize,
    depth: usize,
    seen: Vec<(Expr, Lim)>,
}

/// The limit of `e` as `#x` → +∞, or `None` when the method does not settle it.
pub fn limit(e: &Expr) -> Option<Lim> {
    let mut ctx = Ctx {
        steps: 0,
        depth: 0,
        seen: Vec::new(),
    };
    ctx.limit(e).ok()
}

fn some<T>(x: Option<T>) -> Res<T> {
    x.ok_or(Stop::Refuse)
}

fn exp(s: Expr) -> Expr {
    Expr::pow(Expr::Const(Constant::E), s)
}

fn over(a: &Expr, b: &Expr) -> Expr {
    Expr::Mul(vec![a.clone(), Expr::recip(b.clone())])
}

fn times(c: i128, e: &Expr) -> Expr {
    Expr::Mul(vec![Expr::int(c), e.clone()])
}

/// Everything growing is written as e^s: general powers and hyperbolic functions too.
fn norm(e: &Expr) -> Expr {
    simplify(&norm_inner(&simplify(e)))
}

fn norm_inner(e: &Expr) -> Expr {
    match e {
        Expr::Add(ts) => Expr::Add(ts.iter().map(norm_inner).collect()),
        Expr::Mul(fs) => Expr::Mul(fs.iter().map(norm_inner).collect()),
        Expr::Pow(b, k) => {
            let (b, k) = (norm_inner(b), norm_inner(k));
            match &b {
                Expr::Const(Constant::E) => exp(k),
                // (e^s)^k = e^(s·k): e^s is positive, so this holds for every real k.
                Expr::Pow(e0, s) if **e0 == Expr::Const(Constant::E) => {
                    exp(Expr::Mul(vec![(**s).clone(), k]))
                }
                _ if k.depends_on(X) => exp(Expr::Mul(vec![k, Expr::func(Func::Ln, b)])),
                _ => Expr::pow(b, k),
            }
        }
        Expr::Func(f, a) => {
            let a = norm_inner(a);
            let (p, m) = (exp(a.clone()), exp(Expr::negated(a.clone())));
            let half = Expr::Rat(Q::new(1, 2).expect("half"));
            let sinh = Expr::Add(vec![p.clone(), Expr::negated(m.clone())]);
            let cosh = Expr::Add(vec![p, m]);
            match f {
                Func::Exp => exp(a),
                Func::Sinh => Expr::Mul(vec![half, sinh]),
                Func::Cosh => Expr::Mul(vec![half, cosh]),
                Func::Tanh => over(&sinh, &cosh),
                _ => Expr::func(*f, a),
            }
        }
        other => other.clone(),
    }
}

/// Multiplied out when that is cheap, so that sums cancel.
fn flat(e: &Expr) -> Expr {
    let e = simplify(e);
    expand(&e).map(|x| simplify(&x)).unwrap_or(e)
}

fn value(e: &Expr, x: f64) -> f64 {
    Program::compile(e, &[X.to_string()])
        .map(|p| p.eval(&[x]))
        .unwrap_or(f64::NAN)
}

/// Whether `e` is identically 0. Undecided is a refusal.
fn is_zero(e: &Expr) -> Res<bool> {
    if e.is_zero() {
        return Ok(true);
    }
    let parts = match e {
        Expr::Add(ts) => ts.clone(),
        // A product is 0 only if a factor is.
        Expr::Mul(fs) => {
            for f in fs {
                if is_zero(f)? {
                    return Ok(true);
                }
            }
            return Ok(false);
        }
        Expr::Pow(b, _) if **b == Expr::Const(Constant::E) => return Ok(false),
        Expr::Pow(b, _) => return is_zero(b),
        Expr::Var(_) | Expr::Const(_) | Expr::Rat(_) => return Ok(false),
        other => vec![other.clone()],
    };
    for x in [1.37, 2.11, 3.3, 5.7, 9.1, 17.3, 41.9] {
        let size: f64 = parts.iter().map(|p| value(p, x).abs()).sum();
        let v = value(e, x).abs();
        if v.is_finite() && size.is_finite() && v > 1e-9 * (size + 1e-3) {
            return Ok(false);
        }
    }
    Err(Stop::Refuse)
}

impl Series {
    fn constant(c: Expr) -> Res<Series> {
        let c = flat(&c);
        Ok(Series {
            t: if is_zero(&c)? {
                Vec::new()
            } else {
                vec![(Q::ZERO, c)]
            },
            o: None,
        })
    }

    /// Collects equal powers, drops what cancelled and what the error term covers.
    fn collect(mut raw: Vec<(Q, Expr)>, o: Option<Q>) -> Res<Series> {
        raw.retain(|(k, _)| o.is_none_or(|o| less(*k, o)));
        raw.sort_by(|a, b| a.0.to_f64().total_cmp(&b.0.to_f64()));
        let mut groups: Vec<(Q, Vec<Expr>)> = Vec::new();
        for (k, c) in raw {
            match groups.last_mut() {
                Some((last, cs)) if *last == k => cs.push(c),
                _ => groups.push((k, vec![c])),
            }
        }
        let mut t = Vec::new();
        for (k, cs) in groups {
            let c = flat(&Expr::Add(cs));
            if c.node_count() > MAX_NODES {
                return Err(Stop::Refuse);
            }
            if !is_zero(&c)? {
                t.push((k, c));
            }
        }
        if t.len() > MAX_TERMS {
            return Err(Stop::Refuse);
        }
        Ok(Series { t, o })
    }

    fn add(&self, b: &Series) -> Res<Series> {
        let raw = self.t.iter().chain(&b.t).cloned().collect();
        Series::collect(raw, least(self.o, b.o))
    }

    /// The smallest power present, counting the error term; `None` for an exact 0.
    fn low(&self) -> Option<Q> {
        self.t.first().map(|t| t.0).or(self.o)
    }

    fn mul(&self, b: &Series) -> Res<Series> {
        let (Some(la), Some(lb)) = (self.low(), b.low()) else {
            return Ok(Series {
                t: Vec::new(),
                o: None,
            });
        };
        let shift = |o: Option<Q>, by: Q| match o {
            None => Ok(None),
            Some(o) => some(o.add(by)).map(Some),
        };
        let o = least(shift(self.o, lb)?, shift(b.o, la)?);
        let mut raw = Vec::new();
        for (i, x) in &self.t {
            for (j, y) in &b.t {
                let k = some(i.add(*j))?;
                if o.is_none_or(|o| less(k, o)) {
                    raw.push((k, Expr::Mul(vec![x.clone(), y.clone()])));
                }
            }
        }
        Series::collect(raw, o)
    }

    /// The leading term; `More` when only the error term is left.
    fn lead(&self) -> Res<Option<(Q, Expr)>> {
        match (self.t.first(), self.o) {
            (Some(t), _) => Ok(Some(t.clone())),
            (None, None) => Ok(None),
            (None, Some(_)) => Err(Stop::More),
        }
    }

    /// (a₀, r) with self = a₀ + r and r → 0 in positive powers of ω.
    fn split(&self) -> Res<(Expr, Series)> {
        if self.o.is_some_and(|o| !less(Q::ZERO, o)) {
            return Err(Stop::More);
        }
        let mut a0 = Expr::zero();
        let mut t = Vec::new();
        for (k, c) in &self.t {
            if k.is_negative() {
                return Err(Stop::Refuse);
            }
            if k.is_zero() {
                a0 = c.clone();
            } else {
                t.push((*k, c.clone()));
            }
        }
        Ok((a0, Series { t, o: self.o }))
    }

    /// (k, c, r) with self = c·ω^k·(1 + r).
    fn factor(&self) -> Res<(Q, Expr, Series)> {
        let (k, c) = some(self.lead()?)?;
        let inv = Expr::recip(c.clone());
        let mut raw = Vec::new();
        for (j, d) in &self.t[1..] {
            raw.push((some(j.sub(k))?, Expr::Mul(vec![d.clone(), inv.clone()])));
        }
        let o = match self.o {
            None => None,
            Some(o) => Some(some(o.sub(k))?),
        };
        Ok((k, c, Series::collect(raw, o)?))
    }

    /// Σ cⱼ·rʲ for j = 0…n, where `self` is r. `exact` says the sum really stops at n.
    fn compose(&self, cs: &[Expr], exact: bool) -> Res<Series> {
        let Some(p) = self.low() else {
            return Series::constant(cs[0].clone());
        };
        let o = if exact {
            None
        } else {
            Some(some(p.mul(Q::int(cs.len() as i128)))?)
        };
        let mut sum = Series::constant(cs[0].clone())?;
        sum.o = o;
        let mut power = Series::constant(Expr::one())?;
        for c in &cs[1..] {
            power = power.mul(self)?;
            power = Series::collect(power.t, least(power.o, o))?;
            sum = sum.add(&power.mul(&Series::constant(c.clone())?)?)?;
        }
        Ok(sum)
    }
}

fn less(a: Q, b: Q) -> bool {
    // An overflow here would need exponents near 2¹²⁷; treat it as "not less".
    b.sub(a).is_some_and(|d| !d.is_negative() && !d.is_zero())
}

fn least(a: Option<Q>, b: Option<Q>) -> Option<Q> {
    match (a, b) {
        (Some(a), Some(b)) => Some(if less(a, b) { a } else { b }),
        (a, b) => a.or(b),
    }
}

impl Ctx {
    fn tick(&mut self) -> Res<()> {
        self.steps += 1;
        if self.steps > MAX_STEPS || self.depth > MAX_DEPTH {
            return Err(Stop::Refuse);
        }
        Ok(())
    }

    fn limit(&mut self, e: &Expr) -> Res<Lim> {
        self.tick()?;
        let e = norm(e);
        if !e.depends_on(X) {
            return if value(&e, 1.0).is_finite() {
                Ok(Lim::Val(e))
            } else {
                Err(Stop::Refuse)
            };
        }
        if let Some((_, l)) = self.seen.iter().find(|(s, _)| *s == e) {
            return Ok(l.clone());
        }
        self.depth += 1;
        let out = self.limit_inner(&e);
        self.depth -= 1;
        // `More` is about the series that asked, not about this one.
        let out = out.map_err(|_| Stop::Refuse)?;
        self.seen.push((e, out.clone()));
        Ok(out)
    }

    fn limit_inner(&mut self, e: &Expr) -> Res<Lim> {
        let Some((k, c)) = self.leading(e)? else {
            return Ok(Lim::Val(Expr::zero()));
        };
        if k.is_zero() {
            return self.limit(&c);
        }
        if !k.is_negative() {
            return Ok(Lim::Val(Expr::zero()));
        }
        Ok(if self.positive(&c)? {
            Lim::PosInf
        } else {
            Lim::NegInf
        })
    }

    /// The leading term c·ω^k of `e`, or `None` when `e` is 0.
    fn leading(&mut self, e: &Expr) -> Res<Option<(Q, Expr)>> {
        let (e, h) = match some(self.fastest(e)?)? {
            // x ↦ eˣ maps the class of x to the class of eˣ, so H = x.
            Rep::X => (norm(&e.substitute(X, &exp(Expr::var(X)))), Expr::var(X)),
            Rep::Exp(s) => match self.limit(&s)? {
                Lim::PosInf => (e.clone(), s),
                Lim::NegInf => (e.clone(), flat(&Expr::negated(s))),
                Lim::Val(_) => return Err(Stop::Refuse),
            },
        };
        for n in ORDERS {
            match self.series(&e, &h, n).and_then(|s| s.lead()) {
                Err(Stop::More) => continue,
                other => return other,
            }
        }
        Err(Stop::Refuse)
    }

    /// Whether `e` is positive for all large x. `e` must not be 0.
    fn positive(&mut self, e: &Expr) -> Res<bool> {
        self.tick()?;
        let e = norm(e);
        if !e.depends_on(X) {
            let v = value(&e, 1.0);
            return if v.is_finite() && v.abs() > 1e-12 {
                Ok(v > 0.0)
            } else {
                Err(Stop::Refuse)
            };
        }
        self.depth += 1;
        let lead = self.leading(&e);
        self.depth -= 1;
        let (_, c) = some(lead.map_err(|_| Stop::Refuse)?)?;
        self.positive(&c)
    }

    /// The smallest member of the most rapidly varying class in `e`.
    fn fastest(&mut self, e: &Expr) -> Res<Option<Rep>> {
        self.tick()?;
        if !e.depends_on(X) {
            return Ok(None);
        }
        match e {
            Expr::Var(_) => Ok(Some(Rep::X)),
            Expr::Add(xs) | Expr::Mul(xs) => {
                let mut best = None;
                for x in xs {
                    let next = self.fastest(x)?;
                    best = self.faster(best, next)?;
                }
                Ok(best)
            }
            Expr::Pow(b, s) if **b == Expr::Const(Constant::E) => {
                let inner = self.fastest(s)?;
                match self.limit(s)? {
                    Lim::Val(_) => Ok(inner),
                    _ => self.faster(inner, Some(Rep::Exp((**s).clone()))),
                }
            }
            Expr::Pow(b, _) => self.fastest(b),
            Expr::Func(Func::Floor | Func::Ceil, _) => Err(Stop::Refuse),
            Expr::Func(f, a) => {
                // sin and cos oscillate unless their argument settles.
                if matches!(f, Func::Sin | Func::Cos) && !matches!(self.limit(a)?, Lim::Val(_)) {
                    return Err(Stop::Refuse);
                }
                self.fastest(a)
            }
            _ => Err(Stop::Refuse),
        }
    }

    fn faster(&mut self, a: Option<Rep>, b: Option<Rep>) -> Res<Option<Rep>> {
        let (a, b) = match (a, b) {
            (Some(a), Some(b)) => (a, b),
            (a, b) => return Ok(a.or(b)),
        };
        if a == b {
            return Ok(Some(a));
        }
        let ln = |r: &Rep| match r {
            Rep::X => Expr::func(Func::Ln, Expr::var(X)),
            Rep::Exp(s) => s.clone(),
        };
        let size = |r: &Rep| match r {
            Rep::X => 0,
            Rep::Exp(s) => s.node_count(),
        };
        Ok(Some(match self.limit(&over(&ln(&a), &ln(&b)))? {
            Lim::Val(v) if is_zero(&v)? => b,
            // Same class: the smaller one cannot contain the other.
            Lim::Val(_) => {
                if size(&a) <= size(&b) {
                    a
                } else {
                    b
                }
            }
            _ => a,
        }))
    }

    /// `e` as a series in ω = e^(−h), keeping `n` terms of each infinite expansion.
    fn series(&mut self, e: &Expr, h: &Expr, n: usize) -> Res<Series> {
        self.tick()?;
        if !e.depends_on(X) {
            return Series::constant(e.clone());
        }
        match e {
            Expr::Var(_) => Series::constant(e.clone()),
            Expr::Add(ts) => {
                let mut sum = Series::constant(Expr::zero())?;
                for t in ts {
                    sum = sum.add(&self.series(t, h, n)?)?;
                }
                Ok(sum)
            }
            Expr::Mul(fs) => {
                let mut product = Series::constant(Expr::one())?;
                for f in fs {
                    product = product.mul(&self.series(f, h, n)?)?;
                }
                Ok(product)
            }
            Expr::Pow(b, s) if **b == Expr::Const(Constant::E) => {
                let (a0, r) = self.series(s, h, n)?.split()?;
                // a₀ = c·h + o(h), so e^a₀ = ω^(−c)·e^(a₀ − c·h).
                let c = match self.limit(&over(&a0, h))? {
                    Lim::Val(c) => some(c.as_rat())?,
                    _ => return Err(Stop::Refuse),
                };
                let rest = flat(&Expr::Add(vec![
                    a0,
                    Expr::Mul(vec![Expr::Rat(c.neg()), h.clone()]),
                ]));
                let mut cs = vec![Expr::one()];
                let mut fact = 1i128;
                for j in 1..=n as i128 {
                    fact *= j;
                    cs.push(Expr::Rat(some(Q::new(1, fact))?));
                }
                let front = Series {
                    t: vec![(c.neg(), norm(&exp(rest)))],
                    o: None,
                };
                front.mul(&r.compose(&cs, false)?)
            }
            Expr::Pow(b, k) => {
                let (j, c, r) = self.series(b, h, n)?.factor()?;
                let whole = k.as_rat().and_then(Q::as_int);
                if whole.is_none() && !self.positive(&c)? {
                    return Err(Stop::Refuse);
                }
                let power = if j.is_zero() {
                    Q::ZERO
                } else {
                    some(j.mul(some(k.as_rat())?))?
                };
                // Binomial coefficients; a whole power k ≤ n really stops at k.
                let stop = whole.filter(|w| (0..=n as i128).contains(w));
                let last = stop.unwrap_or(n as i128);
                let mut cs = vec![Expr::one()];
                for i in 1..=last {
                    let prev = cs.last().expect("nonempty").clone();
                    let up = Expr::Add(vec![(**k).clone(), Expr::int(1 - i)]);
                    cs.push(simplify(&Expr::Mul(vec![
                        prev,
                        up,
                        Expr::Rat(some(Q::new(1, i))?),
                    ])));
                }
                let front = Series {
                    t: vec![(power, norm(&Expr::pow(c, (**k).clone())))],
                    o: None,
                };
                front.mul(&r.compose(&cs, stop.is_some())?)
            }
            Expr::Func(Func::Ln, a) => {
                let (k, c, r) = self.series(a, h, n)?.factor()?;
                if !self.positive(&c)? {
                    return Err(Stop::Refuse);
                }
                let mut cs = vec![Expr::zero()];
                for j in 1..=n as i128 {
                    cs.push(Expr::Rat(some(Q::new(if j % 2 == 1 { 1 } else { -1 }, j))?));
                }
                let front = Expr::Add(vec![
                    self.ln(&c)?,
                    Expr::Mul(vec![Expr::Rat(k.neg()), h.clone()]),
                ]);
                Series::constant(front)?.add(&r.compose(&cs, false)?)
            }
            Expr::Func(Func::Abs, a) => {
                let s = if self.positive(a)? { 1 } else { -1 };
                self.series(&norm(&times(s, a)), h, n)
            }
            Expr::Func(Func::Sign, a) => {
                let s = if self.positive(a)? { 1 } else { -1 };
                Series::constant(Expr::int(s))
            }
            Expr::Func(f, a) => self.analytic(*f, a, h, n),
            _ => Err(Stop::Refuse),
        }
    }

    /// f(a₀ + r) = Σ f⁽ʲ⁾(a₀)·rʲ/j!, for f analytic at the limit of its argument.
    fn analytic(&mut self, f: Func, a: &Expr, h: &Expr, n: usize) -> Res<Series> {
        let at = match self.limit(a)? {
            Lim::Val(v) => value(&v, 1.0),
            l if f == Func::Atan => {
                // atan a = ±π/2 − atan(1/a)
                let s = if l == Lim::PosInf { 1 } else { -1 };
                let quarter = Expr::Mul(vec![
                    Expr::Rat(some(Q::new(s, 2))?),
                    Expr::Const(Constant::Pi),
                ]);
                let flipped = norm(&Expr::recip(a.clone()));
                let rest = self.analytic(f, &flipped, h, n)?;
                return Series::constant(quarter)?
                    .add(&rest.mul(&Series::constant(Expr::int(-1))?)?);
            }
            _ => return Err(Stop::Refuse),
        };
        let smooth = match f {
            Func::Sin | Func::Cos | Func::Atan | Func::Erf => true,
            Func::Asin | Func::Acos => at.abs() < 1.0 - 1e-9,
            _ => false,
        };
        if !smooth {
            return Err(Stop::Refuse);
        }
        let (a0, r) = self.series(a, h, n)?.split()?;
        let mut g = Expr::func(f, Expr::var(U));
        let mut cs = Vec::new();
        let mut fact = 1i128;
        for j in 0..=n as i128 {
            if j > 0 {
                g = simplify(&derivative(&g, U));
                fact *= j;
            }
            if g.node_count() > MAX_NODES {
                return Err(Stop::Refuse);
            }
            cs.push(simplify(&Expr::Mul(vec![
                Expr::Rat(some(Q::new(1, fact))?),
                g.substitute(U, &a0),
            ])));
        }
        r.compose(&cs, false)
    }

    /// ln c for an eventually positive c, split over products and powers so logs cancel.
    fn ln(&mut self, c: &Expr) -> Res<Expr> {
        Ok(match c {
            Expr::Mul(fs) => {
                let mut out = Vec::new();
                for f in fs {
                    let s = if self.positive(f)? { 1 } else { -1 };
                    out.push(self.ln(&simplify(&times(s, f)))?);
                }
                Expr::Add(out)
            }
            Expr::Pow(b, k) if **b == Expr::Const(Constant::E) => (**k).clone(),
            Expr::Pow(b, k) => {
                let s = if self.positive(b)? { 1 } else { -1 };
                Expr::Mul(vec![(**k).clone(), self.ln(&simplify(&times(s, b)))?])
            }
            other => Expr::func(Func::Ln, other.clone()),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;
    use crate::print::to_text;

    fn at_inf(s: &str) -> String {
        let e = parse(s).unwrap().substitute("x", &Expr::var(X));
        match limit(&e) {
            Some(Lim::Val(v)) => to_text(&v),
            Some(Lim::PosInf) => "inf".into(),
            Some(Lim::NegInf) => "-inf".into(),
            None => "refused".into(),
        }
    }

    #[test]
    fn exponentials_dominate() {
        for (s, want) in [
            ("e^x/x^100", "inf"),
            ("x - ln(e^x + 1)", "0"),
            ("e^(x + e^(-x)) - e^x", "1"),
            ("x^10 e^(-x^2)", "0"),
            ("ln(x)^10/x", "0"),
            ("ln(ln(x))/ln(x)", "0"),
            ("(1 + 1/x)^x", "e"),
            ("e^(e^x)/e^(e^(x - 1))", "inf"),
        ] {
            assert_eq!(at_inf(s), want, "{s}");
        }
    }

    #[test]
    fn refuses_oscillation() {
        for s in ["sin(x)", "sin(x)/x", "floor(x)/x"] {
            assert_eq!(at_inf(s), "refused", "{s}");
        }
    }
}
