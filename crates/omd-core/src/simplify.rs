//! Canonical simplification. Rules are the conventional CAS ones and are applied on the
//! generic real domain: `x/x → 1` and `0·f(x) → 0` drop isolated points where the input
//! was undefined. Rules that would widen a domain, such as `(√x)² → x`, are not applied.
//! `exp(u)` is normalised to `e^u` so equivalent inputs compare equal.

use crate::error::{Error, Result};
use crate::expr::{Constant, Expr, Func};
use crate::print::to_text;
use crate::rational::Q;
use std::cmp::Ordering;

const EXPAND_TERM_LIMIT: usize = 2048;

#[derive(Clone, Copy)]
enum Num {
    Q(Q),
    F(f64),
}

impl Num {
    fn of(e: &Expr) -> Option<Num> {
        match e {
            Expr::Rat(q) => Some(Num::Q(*q)),
            Expr::Float(v) => Some(Num::F(*v)),
            _ => None,
        }
    }
    fn f(self) -> f64 {
        match self {
            Num::Q(q) => q.to_f64(),
            Num::F(v) => v,
        }
    }
    fn add(self, o: Num) -> Num {
        match (self, o) {
            (Num::Q(a), Num::Q(b)) => a
                .add(b)
                .map(Num::Q)
                .unwrap_or(Num::F(a.to_f64() + b.to_f64())),
            _ => Num::F(self.f() + o.f()),
        }
    }
    fn mul(self, o: Num) -> Num {
        match (self, o) {
            (Num::Q(a), Num::Q(b)) => a
                .mul(b)
                .map(Num::Q)
                .unwrap_or(Num::F(a.to_f64() * b.to_f64())),
            _ => Num::F(self.f() * o.f()),
        }
    }
    fn is_zero(self) -> bool {
        match self {
            Num::Q(q) => q.is_zero(),
            Num::F(v) => v == 0.0,
        }
    }
    fn is_one(self) -> bool {
        match self {
            Num::Q(q) => q.is_one(),
            Num::F(v) => v == 1.0,
        }
    }
    fn expr(self) -> Expr {
        match self {
            Num::Q(q) => Expr::Rat(q),
            Num::F(v) => Expr::Float(v),
        }
    }
}

pub fn simplify(e: &Expr) -> Expr {
    match e {
        Expr::Rat(_) | Expr::Const(_) | Expr::Var(_) => e.clone(),
        Expr::Float(v) => float(*v),
        Expr::Add(xs) => add(xs.iter().map(simplify).collect()),
        Expr::Mul(xs) => mul(xs.iter().map(simplify).collect()),
        Expr::Pow(b, x) => pow(simplify(b), simplify(x)),
        Expr::Func(f, a) => func(*f, simplify(a)),
    }
}

fn float(v: f64) -> Expr {
    Expr::Float(if v == 0.0 { 0.0 } else { v })
}

fn split_coefficient(t: &Expr) -> (Num, Expr) {
    if let Expr::Mul(fs) = t
        && let Some(c) = fs.first().and_then(Num::of)
    {
        let rest: Vec<Expr> = fs[1..].to_vec();
        return (
            c,
            if rest.len() == 1 {
                rest.into_iter().next().expect("one")
            } else {
                Expr::Mul(rest)
            },
        );
    }
    (Num::Q(Q::ONE), t.clone())
}

fn attach(c: Num, rest: Expr) -> Expr {
    if c.is_one() {
        return rest;
    }
    let mut fs = vec![c.expr()];
    match rest {
        Expr::Mul(xs) => fs.extend(xs),
        other => fs.push(other),
    }
    Expr::Mul(fs)
}

fn add(xs: Vec<Expr>) -> Expr {
    let mut flat = Vec::with_capacity(xs.len());
    for x in xs {
        match x {
            Expr::Add(inner) => flat.extend(inner),
            other => flat.push(other),
        }
    }
    let mut constant = Num::Q(Q::ZERO);
    let mut groups: Vec<(Expr, Num)> = Vec::new();
    for t in flat {
        if let Some(n) = Num::of(&t) {
            constant = constant.add(n);
            continue;
        }
        let (c, rest) = split_coefficient(&t);
        match groups.iter_mut().find(|(r, _)| *r == rest) {
            Some(g) => g.1 = g.1.add(c),
            None => groups.push((rest, c)),
        }
    }
    let mut terms: Vec<Expr> = groups
        .into_iter()
        .filter(|(_, c)| !c.is_zero())
        .map(|(r, c)| attach(c, r))
        .collect();
    terms.sort_by(term_order);
    if !constant.is_zero() {
        terms.push(constant.expr());
    }
    match terms.len() {
        0 => Expr::zero(),
        1 => terms.pop().expect("one"),
        _ => Expr::Add(terms),
    }
}

fn mul(xs: Vec<Expr>) -> Expr {
    let mut flat = Vec::with_capacity(xs.len());
    for x in xs {
        match x {
            Expr::Mul(inner) => flat.extend(inner),
            other => flat.push(other),
        }
    }
    let mut coefficient = Num::Q(Q::ONE);
    let mut powers: Vec<(Expr, Vec<Expr>)> = Vec::new();
    for f in flat {
        if let Some(n) = Num::of(&f) {
            coefficient = coefficient.mul(n);
            continue;
        }
        let (base, exponent) = match f {
            Expr::Pow(b, e) => (*b, *e),
            other => (other, Expr::one()),
        };
        match powers.iter_mut().find(|(b, _)| *b == base) {
            Some(p) => p.1.push(exponent),
            None => powers.push((base, vec![exponent])),
        }
    }
    if coefficient.is_zero() {
        return Expr::zero();
    }
    let mut factors = Vec::new();
    for (base, exps) in powers {
        let exponent = if exps.len() == 1 {
            exps.into_iter().next().expect("one")
        } else {
            add(exps)
        };
        match pow(base, exponent) {
            p if Num::of(&p).is_some() => {
                coefficient = coefficient.mul(Num::of(&p).expect("number"))
            }
            Expr::Mul(inner) => {
                for f in inner {
                    match Num::of(&f) {
                        Some(n) => coefficient = coefficient.mul(n),
                        None => factors.push(f),
                    }
                }
            }
            p => factors.push(p),
        }
    }
    if coefficient.is_zero() {
        return Expr::zero();
    }
    factors.sort_by(factor_order);
    if factors.is_empty() {
        return coefficient.expr();
    }
    // c·(a + b) → c·a + c·b when the sum is the only factor, so sums can cancel.
    if factors.len() == 1 && !coefficient.is_one() && matches!(factors[0], Expr::Add(_)) {
        let Some(Expr::Add(terms)) = factors.pop() else {
            unreachable!()
        };
        return add(terms
            .into_iter()
            .map(|t| mul(vec![coefficient.expr(), t]))
            .collect());
    }
    if coefficient.is_one() && factors.len() == 1 {
        return factors.pop().expect("one");
    }
    if !coefficient.is_one() {
        factors.insert(0, coefficient.expr());
    }
    Expr::Mul(factors)
}

fn real_pow(b: f64, e: f64) -> f64 {
    if b < 0.0 && e.fract() != 0.0 {
        return f64::NAN;
    }
    b.powf(e)
}

fn pow(b: Expr, e: Expr) -> Expr {
    if e.is_zero() {
        return Expr::one();
    }
    if e.is_one() {
        return b;
    }
    if b.is_one() {
        return Expr::one();
    }
    match (&b, &e) {
        (Expr::Rat(bq), Expr::Rat(eq)) => {
            if bq.is_zero() {
                // 0^(−k) is a division by zero: keep it undefined so 0/0 never becomes 0.
                return if eq.is_negative() {
                    float(f64::NAN)
                } else {
                    Expr::zero()
                };
            }
            if let Some(r) = if eq.is_int() {
                bq.pow_int(eq.numer())
            } else {
                bq.pow_rational(*eq)
            } {
                return Expr::Rat(r);
            }
            // Pull perfect powers out of roots: 12^(1/2) → 2·3^(1/2).
            if !eq.is_int()
                && eq.numer() == 1
                && bq.is_int()
                && !bq.is_negative()
                && bq.numer() < 1_000_000_000
            {
                let q = eq.denom() as u32;
                let n = bq.numer();
                let mut outside: i128 = 1;
                let mut inside = n;
                let mut k: i128 = 2;
                while k.checked_pow(q).is_some_and(|kq| kq <= inside) {
                    let kq = k.pow(q);
                    while inside % kq == 0 {
                        inside /= kq;
                        outside *= k;
                    }
                    k += 1;
                }
                if outside > 1 {
                    return mul(vec![
                        Expr::int(outside),
                        Expr::pow(Expr::int(inside), e.clone()),
                    ]);
                }
            }
            return Expr::pow(b, e);
        }
        _ if b.is_number() && e.is_number() => {
            return float(real_pow(
                Num::of(&b).expect("n").f(),
                Num::of(&e).expect("n").f(),
            ));
        }
        _ => {}
    }
    if b.is_zero()
        && let Some(q) = e.as_rat()
        && !q.is_negative()
    {
        return Expr::zero();
    }
    match b {
        Expr::Pow(inner, k) => {
            if let (Some(kq), Some(eq)) = (k.as_rat(), e.as_rat()) {
                // (u^k)^n = u^(k·n) for integer n, unless an even root would become odd
                // and widen the domain: (√x)² stays as written.
                if eq.is_int()
                    && let Some(kn) = kq.mul(eq)
                    && (kq.denom() % 2 == 1 || kn.denom() % 2 == 0)
                {
                    return pow(*inner, Expr::Rat(kn));
                }
                // (u^(2m))^(1/2) = |u|^m on the reals.
                if let Some(m) = kq.as_int()
                    && m % 2 == 0
                    && eq == Q::new(1, 2).expect("half")
                {
                    return pow(func(Func::Abs, *inner), Expr::int(m / 2));
                }
            }
            Expr::pow(Expr::Pow(inner, k), e)
        }
        Expr::Mul(fs) if e.as_rat().is_some_and(Q::is_int) => {
            mul(fs.into_iter().map(|f| pow(f, e.clone())).collect())
        }
        other => Expr::pow(other, e),
    }
}

/// `k·π` with `k` rational, if `a` has that shape.
fn pi_multiple(a: &Expr) -> Option<Q> {
    match a {
        Expr::Const(Constant::Pi) => Some(Q::ONE),
        Expr::Mul(fs) if fs.len() == 2 && fs[1] == Expr::Const(Constant::Pi) => fs[0].as_rat(),
        _ => None,
    }
}

fn func(f: Func, a: Expr) -> Expr {
    if f == Func::Exp {
        return pow(Expr::Const(Constant::E), a);
    }
    if let Expr::Float(v) = a {
        return float(f.apply(v));
    }
    if let Expr::Rat(q) = a {
        let exact = match f {
            Func::Abs => Some(q.abs()),
            Func::Sign => Some(Q::int(q.numer().signum())),
            Func::Floor => Some(Q::int(q.numer().div_euclid(q.denom()))),
            Func::Ceil => Some(Q::int(-(-q.numer()).div_euclid(q.denom()))),
            Func::Sin
            | Func::Tan
            | Func::Asin
            | Func::Atan
            | Func::Sinh
            | Func::Tanh
            | Func::Erf
                if q.is_zero() =>
            {
                Some(Q::ZERO)
            }
            Func::Cos | Func::Cosh | Func::Sec if q.is_zero() => Some(Q::ONE),
            Func::Acos | Func::Ln if q.is_one() => Some(Q::ZERO),
            _ => None,
        };
        if let Some(r) = exact {
            return Expr::Rat(r);
        }
    }
    if let Some(k) = pi_multiple(&a) {
        let twice = k.mul(Q::int(2)).and_then(Q::as_int);
        match (f, k.as_int(), twice) {
            (Func::Sin | Func::Tan, Some(_), _) => return Expr::zero(),
            (Func::Cos, Some(n), _) => return Expr::int(if n % 2 == 0 { 1 } else { -1 }),
            (Func::Sin, None, Some(h)) => {
                return Expr::int(if h.rem_euclid(4) == 1 { 1 } else { -1 });
            }
            (Func::Cos, None, Some(_)) => return Expr::zero(),
            _ => {}
        }
    }
    match (f, &a) {
        (Func::Ln, Expr::Const(Constant::E)) => return Expr::one(),
        (Func::Ln, Expr::Pow(b, x)) if **b == Expr::Const(Constant::E) => return (**x).clone(),
        (Func::Abs, Expr::Func(Func::Abs, _)) => return a,
        (Func::Abs, Expr::Mul(fs)) if fs.first().is_some_and(Expr::is_number) => {
            let (c, rest) = split_coefficient(&a);
            let c = match c {
                Num::Q(q) => Num::Q(q.abs()),
                Num::F(v) => Num::F(v.abs()),
            };
            return mul(vec![c.expr(), func(Func::Abs, rest)]);
        }
        _ => {}
    }
    Expr::func(f, a)
}

fn degree(e: &Expr) -> f64 {
    match e {
        Expr::Var(_) => 1.0,
        Expr::Pow(b, x) => x.as_rat().map(|q| degree(b) * q.to_f64()).unwrap_or(0.0),
        Expr::Mul(fs) => fs.iter().map(degree).sum(),
        Expr::Add(ts) => ts.iter().map(degree).fold(0.0, f64::max),
        _ => 0.0,
    }
}

fn term_order(a: &Expr, b: &Expr) -> Ordering {
    degree(b)
        .total_cmp(&degree(a))
        .then_with(|| to_text(&split_coefficient(a).1).cmp(&to_text(&split_coefficient(b).1)))
}

fn factor_class(e: &Expr) -> u8 {
    match e {
        Expr::Rat(_) | Expr::Float(_) => 0,
        Expr::Const(_) => 1,
        Expr::Var(_) => 2,
        // x^2 sits with the variables; e^(-x^2) and 2^x sit with the functions.
        Expr::Pow(b, x) if Num::of(x).is_some() => factor_class(b).max(2),
        Expr::Pow(..) | Expr::Func(..) => 3,
        Expr::Add(_) => 4,
        Expr::Mul(_) => 5,
    }
}

fn factor_order(a: &Expr, b: &Expr) -> Ordering {
    let base = |e: &Expr| match e {
        Expr::Pow(b, _) => to_text(b),
        other => to_text(other),
    };
    factor_class(a)
        .cmp(&factor_class(b))
        .then_with(|| base(a).cmp(&base(b)))
        .then_with(|| to_text(a).cmp(&to_text(b)))
}

/// Distributes products over sums and expands small integer powers of sums.
pub fn expand(e: &Expr) -> Result<Expr> {
    let e = simplify(e);
    expand_inner(&e).map(|x| simplify(&x))
}

fn terms_of(e: Expr) -> Vec<Expr> {
    match e {
        Expr::Add(ts) => ts,
        other => vec![other],
    }
}

fn distribute(factors: Vec<Expr>) -> Result<Expr> {
    let mut acc = vec![Expr::one()];
    for f in factors {
        let ts = terms_of(f);
        if acc.len() * ts.len() > EXPAND_TERM_LIMIT {
            return Err(Error::budget(format!(
                "Expansion would exceed {EXPAND_TERM_LIMIT} terms"
            )));
        }
        let mut next = Vec::with_capacity(acc.len() * ts.len());
        for a in &acc {
            for t in &ts {
                next.push(mul(vec![a.clone(), t.clone()]));
            }
        }
        acc = next;
    }
    Ok(add(acc))
}

fn expand_inner(e: &Expr) -> Result<Expr> {
    Ok(match e {
        Expr::Add(ts) => add(ts.iter().map(expand_inner).collect::<Result<_>>()?),
        Expr::Mul(fs) => distribute(fs.iter().map(expand_inner).collect::<Result<_>>()?)?,
        Expr::Pow(b, x) => {
            let b = expand_inner(b)?;
            match (x.as_rat().and_then(Q::as_int), &b) {
                (Some(n), Expr::Add(_)) if (2..=24).contains(&n) => {
                    distribute(vec![b; n as usize])?
                }
                _ => pow(b, expand_inner(x)?),
            }
        }
        Expr::Func(f, a) => func(*f, expand_inner(a)?),
        other => other.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;

    fn s(t: &str) -> String {
        to_text(&simplify(&parse(t).unwrap()))
    }
    fn x(t: &str) -> String {
        to_text(&expand(&parse(t).unwrap()).unwrap())
    }

    #[test]
    fn collects_terms_and_powers() {
        assert_eq!(s("x + x"), "2x");
        assert_eq!(s("x*x^2"), "x^3");
        assert_eq!(s("x/x"), "1");
        assert_eq!(s("(x+1) - (x-1)"), "2");
        assert_eq!(s("3x^2 + 2x - x^2 + 1"), "2x^2 + 2x + 1");
        assert_eq!(s("2^(1/2)*2^(1/2)"), "2");
        assert_eq!(s("sqrt(12)"), "2sqrt(3)");
        assert_eq!(s("sqrt(x^2)"), "abs(x)");
        assert_eq!(s("(sqrt(x))^2"), "sqrt(x)^2");
        assert_eq!(s("exp(ln(x))"), "e^(ln(x))");
        assert_eq!(s("ln(exp(x))"), "x");
        assert_eq!(s("sin(pi) + cos(pi) + sin(pi/2)"), "0");
        assert_eq!(s("0.1 + 0.2"), "3/10");
        assert_eq!(s("e^(-x^2)*x*c*(-2)"), "-2c*x*e^(-x^2)");
        assert_eq!(s("sin(x)*2^x*x^2"), "x^2*2^x*sin(x)");
    }

    #[test]
    fn expands() {
        assert_eq!(x("(x+1)^2"), "x^2 + 2x + 1");
        assert_eq!(x("(x+1)(x-1)"), "x^2 - 1");
        assert_eq!(x("(a+b)^3 - a^3 - b^3"), "3a*b^2 + 3a^2*b");
        assert!(expand(&parse("(x+y+z+w)^24").unwrap()).is_err());
    }
}
