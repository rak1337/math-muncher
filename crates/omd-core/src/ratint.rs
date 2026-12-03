//! Exact antiderivatives of rational functions with rational coefficients.
//!
//! The method is the standard one from computer algebra (Bronstein, *Symbolic Integration I*,
//! chapter 2), not a table of forms:
//!
//! 1. Polynomial division splits off the polynomial part.
//! 2. Hermite reduction (Mack's linear version) finds the rational part using only gcds and
//!    extended Euclid, so no factoring is needed. What is left is `A/D` with `D` square-free.
//!    Linear and quadratic factors of `D` over Q are then split off by exact partial
//!    fractions, and the next steps see only the rest.
//! 3. Rothstein–Trager: `∫A/D = Σ c·ln gcd(D, A − c·D′)` over the roots `c` of the resultant
//!    `R(t) = res_x(D, A − t·D′)`. Those roots are the residues `A(r)/D′(r)` at the roots of
//!    `D`, so they are found numerically instead of by expanding `R`, which overflows quickly.
//! 4. Roots of `R` that are rational give `ln|·|` terms with rational coefficients. Roots in
//!    conjugate pairs of a quadratic factor are handled in `Q(√d)`: real pairs give two
//!    logarithms, complex pairs give a logarithm and arctangents through Rioboo's conversion,
//!    which keeps the answer continuous on the real line.
//!
//! Floating point only proposes residues: each is confirmed by an exact gcd, the gcds must
//! account for every root of `D`, and the caller differentiates the whole answer back.
//! When the rest of the answer needs algebraic numbers of degree three or more (as for
//! `1/(x³ − 2)`), nothing is found and the caller refuses.
//! All arithmetic is checked: an overflow refuses instead of wrapping.

use crate::antiderivative::over_small;
use crate::expr::{Expr, Func};
use crate::rational::Q;

/// Largest denominator degree accepted, after cancelling common factors.
pub const MAX_DEGREE: usize = 12;
const MAX_ATAN_DEPTH: usize = 16;

/// Why a rational function could not be integrated here.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refusal {
    /// The degree is over [`MAX_DEGREE`].
    TooLarge,
    /// Exact arithmetic overflowed 128-bit rationals.
    Overflow,
    /// No logarithmic part was found with rational numbers and square roots. This is usually
    /// because it needs roots of a cubic or higher, but that is not proved.
    NotFound,
}

/// An element `a + b·√d` of `Q(√d)`. With `d = 0` it is a plain rational.
#[derive(Clone, Copy, Debug, PartialEq)]
struct K {
    a: Q,
    b: Q,
}

impl K {
    const ZERO: K = K {
        a: Q::ZERO,
        b: Q::ZERO,
    };
    const ONE: K = K {
        a: Q::ONE,
        b: Q::ZERO,
    };
    fn q(a: Q) -> K {
        K { a, b: Q::ZERO }
    }
    fn is_zero(self) -> bool {
        self.a.is_zero() && self.b.is_zero()
    }
    fn conj(self) -> K {
        K {
            a: self.a,
            b: self.b.neg(),
        }
    }
}

/// Arithmetic in `Q(√d)`; `d` is not a rational square, or `0` for `Q` itself.
#[derive(Clone, Copy, Debug)]
struct F {
    d: Q,
}

/// Polynomial, lowest coefficient first, with no trailing zeros; the zero polynomial is empty.
type P = Vec<K>;

const QF: F = F { d: Q::ZERO };

impl F {
    fn add(self, x: K, y: K) -> Option<K> {
        Some(K {
            a: x.a.add(y.a)?,
            b: x.b.add(y.b)?,
        })
    }
    fn neg(self, x: K) -> K {
        K {
            a: x.a.neg(),
            b: x.b.neg(),
        }
    }
    fn sub(self, x: K, y: K) -> Option<K> {
        self.add(x, self.neg(y))
    }
    fn mul(self, x: K, y: K) -> Option<K> {
        Some(K {
            a: x.a.mul(y.a)?.add(self.d.mul(x.b)?.mul(y.b)?)?,
            b: x.a.mul(y.b)?.add(x.b.mul(y.a)?)?,
        })
    }
    fn inv(self, x: K) -> Option<K> {
        let n = x.a.mul(x.a)?.sub(self.d.mul(x.b)?.mul(x.b)?)?;
        Some(K {
            a: x.a.div(n)?,
            b: x.b.neg().div(n)?,
        })
    }

    fn padd(self, a: &P, b: &P) -> Option<P> {
        let mut out = vec![K::ZERO; a.len().max(b.len())];
        for (i, o) in out.iter_mut().enumerate() {
            let x = a.get(i).copied().unwrap_or(K::ZERO);
            let y = b.get(i).copied().unwrap_or(K::ZERO);
            *o = self.add(x, y)?;
        }
        Some(trim(out))
    }
    fn pneg(self, a: &P) -> P {
        a.iter().map(|&c| self.neg(c)).collect()
    }
    fn psub(self, a: &P, b: &P) -> Option<P> {
        self.padd(a, &self.pneg(b))
    }
    fn pmul(self, a: &P, b: &P) -> Option<P> {
        if a.is_empty() || b.is_empty() {
            return Some(Vec::new());
        }
        let mut out = vec![K::ZERO; a.len() + b.len() - 1];
        for (i, &x) in a.iter().enumerate() {
            for (j, &y) in b.iter().enumerate() {
                out[i + j] = self.add(out[i + j], self.mul(x, y)?)?;
            }
        }
        Some(trim(out))
    }
    fn pscale(self, a: &P, k: K) -> Option<P> {
        Some(trim(
            a.iter()
                .map(|&c| self.mul(c, k))
                .collect::<Option<Vec<_>>>()?,
        ))
    }
    /// `a = q·b + r` with `deg r < deg b`.
    fn divrem(self, a: &P, b: &P) -> Option<(P, P)> {
        let lead = self.inv(*b.last()?)?;
        let mut r = a.clone();
        if r.len() < b.len() {
            return Some((Vec::new(), r));
        }
        let mut q = vec![K::ZERO; r.len() - b.len() + 1];
        for i in (0..q.len()).rev() {
            let c = self.mul(r[i + b.len() - 1], lead)?;
            q[i] = c;
            for (j, &bj) in b.iter().enumerate() {
                r[i + j] = self.sub(r[i + j], self.mul(c, bj)?)?;
            }
        }
        r.truncate(b.len() - 1);
        Some((trim(q), trim(r)))
    }
    /// `a / b` when `b` divides `a` exactly.
    fn exact(self, a: &P, b: &P) -> Option<P> {
        let (q, r) = self.divrem(a, b)?;
        r.is_empty().then_some(q)
    }
    fn monic(self, a: &P) -> Option<P> {
        match a.last() {
            None => Some(Vec::new()),
            Some(&l) => self.pscale(a, self.inv(l)?),
        }
    }
    fn deriv(self, a: &P) -> Option<P> {
        let mut out = Vec::new();
        for (k, &c) in a.iter().enumerate().skip(1) {
            out.push(self.mul(c, K::q(Q::int(k as i128)))?);
        }
        Some(trim(out))
    }
    /// A nonzero multiple of `p` with small coefficients: over Q the primitive integer
    /// polynomial, otherwise the monic one. Keeps Euclid's remainders from growing.
    fn scale_of(self, p: &P) -> Option<K> {
        let l = *p.last()?;
        if !self.d.is_zero() {
            return self.inv(l);
        }
        let (mut den, mut num) = (1i128, 0i128);
        for c in p {
            den = lcm(den, c.a.denom())?;
            num = igcd(num, c.a.numer());
        }
        let k = Q::new(den, num)?;
        Some(K::q(if l.a.is_negative() { k.neg() } else { k }))
    }
    fn gcd(self, a: &P, b: &P) -> Option<P> {
        let (mut a, mut b) = (a.clone(), b.clone());
        while !b.is_empty() {
            let (_, r) = self.divrem(&a, &b)?;
            a = b;
            b = match self.scale_of(&r) {
                Some(k) => self.pscale(&r, k)?,
                None => r,
            };
        }
        self.monic(&a)
    }
    /// `(s, t, g)` with `s·a + t·b = g = gcd(a, b)`, `g` monic.
    fn ext(self, a: &P, b: &P) -> Option<(P, P, P)> {
        let (mut r0, mut r1) = (a.clone(), b.clone());
        let (mut s0, mut s1) = (vec![K::ONE], Vec::new());
        let (mut t0, mut t1) = (Vec::new(), vec![K::ONE]);
        while !r1.is_empty() {
            let (q, r) = self.divrem(&r0, &r1)?;
            let s = self.psub(&s0, &self.pmul(&q, &s1)?)?;
            let t = self.psub(&t0, &self.pmul(&q, &t1)?)?;
            let k = self.scale_of(&r).unwrap_or(K::ONE);
            let (r, s, t) = (
                self.pscale(&r, k)?,
                self.pscale(&s, k)?,
                self.pscale(&t, k)?,
            );
            (r0, r1) = (r1, r);
            (s0, s1) = (s1, s);
            (t0, t1) = (t1, t);
        }
        let l = self.inv(*r0.last()?)?;
        Some((
            self.pscale(&s0, l)?,
            self.pscale(&t0, l)?,
            self.pscale(&r0, l)?,
        ))
    }
    /// `(s, t)` with `s·a + t·b = c` and `deg s < deg b`, when gcd(a, b) divides c.
    fn solve(self, a: &P, b: &P, c: &P) -> Option<(P, P)> {
        let (s, t, g) = self.ext(a, b)?;
        let q = self.exact(c, &g)?;
        let s = self.pmul(&s, &q)?;
        let t = self.pmul(&t, &q)?;
        if b.len() > 1 && s.len() >= b.len() {
            let (q2, s2) = self.divrem(&s, b)?;
            let t2 = self.padd(&t, &self.pmul(&q2, a)?)?;
            return Some((s2, t2));
        }
        Some((s, t))
    }
}

fn igcd(mut a: i128, mut b: i128) -> i128 {
    (a, b) = (a.abs(), b.abs());
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

fn lcm(a: i128, b: i128) -> Option<i128> {
    (a / igcd(a, b).max(1)).checked_mul(b)
}

fn trim(mut p: P) -> P {
    while p.last().is_some_and(|c| c.is_zero()) {
        p.pop();
    }
    p
}

fn from_q(c: &[Q]) -> P {
    trim(c.iter().map(|&q| K::q(q)).collect())
}

/// Numerator and denominator coefficients of `e` as a rational function of `v` with
/// rational coefficients, with common factors cancelled and the denominator monic.
pub fn parts(e: &Expr, v: &str) -> Option<(Vec<Q>, Vec<Q>)> {
    let (n, d) = walk(e, v)?;
    if d.is_empty() {
        return None;
    }
    let g = QF.gcd(&n, &d)?;
    let (n, d) = if g.is_empty() {
        (n, d)
    } else {
        (QF.exact(&n, &g)?, QF.exact(&d, &g)?)
    };
    let l = QF.inv(*d.last()?)?;
    let (n, d) = (QF.pscale(&n, l)?, QF.pscale(&d, l)?);
    let back = |p: &P| p.iter().map(|c| c.a).collect::<Vec<Q>>();
    Some((back(&n), back(&d)))
}

fn walk(e: &Expr, v: &str) -> Option<(P, P)> {
    let one = vec![K::ONE];
    let out = match e {
        Expr::Rat(q) => (from_q(&[*q]), one),
        Expr::Var(name) if name == v => (vec![K::ZERO, K::ONE], one),
        Expr::Add(ts) => {
            let (mut n, mut d) = (Vec::new(), one);
            for t in ts {
                let (tn, td) = walk(t, v)?;
                n = QF.padd(&QF.pmul(&n, &td)?, &QF.pmul(&tn, &d)?)?;
                d = QF.pmul(&d, &td)?;
                (n, d) = reduce(n, d)?;
            }
            (n, d)
        }
        Expr::Mul(fs) => {
            let (mut n, mut d) = (one.clone(), one);
            for f in fs {
                let (fn_, fd) = walk(f, v)?;
                n = QF.pmul(&n, &fn_)?;
                d = QF.pmul(&d, &fd)?;
                (n, d) = reduce(n, d)?;
            }
            (n, d)
        }
        Expr::Pow(b, k) => {
            let k = k.as_rat()?.as_int()?;
            if k.unsigned_abs() > MAX_DEGREE as u128 {
                return None;
            }
            let (bn, bd) = walk(b, v)?;
            let (bn, bd) = if k < 0 { (bd, bn) } else { (bn, bd) };
            let (mut n, mut d) = (one.clone(), one);
            for _ in 0..k.unsigned_abs() {
                n = QF.pmul(&n, &bn)?;
                d = QF.pmul(&d, &bd)?;
            }
            (n, d)
        }
        _ => return None,
    };
    if out.0.len() > 2 * MAX_DEGREE + 1 || out.1.len() > 2 * MAX_DEGREE + 1 {
        return None;
    }
    Some(out)
}

fn reduce(n: P, d: P) -> Option<(P, P)> {
    if d.is_empty() {
        return None;
    }
    if n.is_empty() {
        return Some((n, vec![K::ONE]));
    }
    let g = QF.gcd(&n, &d)?;
    Some((QF.exact(&n, &g)?, QF.exact(&d, &g)?))
}

/// ∫ num/den dx. `den` must be nonzero; both as returned by [`parts`].
pub fn integrate(num: &[Q], den: &[Q], v: &str) -> Result<Expr, Refusal> {
    if den.len() > MAX_DEGREE + 1 || num.len() > 2 * MAX_DEGREE + 1 {
        return Err(Refusal::TooLarge);
    }
    let x = Expr::var(v);
    let ov = Refusal::Overflow;
    let (n, d) = (from_q(num), from_q(den));
    let (poly, a) = QF.divrem(&n, &d).ok_or(ov)?;
    let mut out = vec![antiderive_poly(&poly, &x).ok_or(ov)?];

    // Hermite reduction: ∫a/d = g + ∫a/d* with d* square-free.
    let mut a = a;
    let mut dm = QF.gcd(&d, &QF.deriv(&d).ok_or(ov)?).ok_or(ov)?;
    let ds = QF.exact(&d, &dm).ok_or(ov)?;
    while dm.len() > 1 {
        let dm2 = QF.gcd(&dm, &QF.deriv(&dm).ok_or(ov)?).ok_or(ov)?;
        let dms = QF.exact(&dm, &dm2).ok_or(ov)?;
        // −d*·dm′/dm is a polynomial.
        let lhs = QF
            .exact(&QF.pmul(&ds, &QF.deriv(&dm).ok_or(ov)?).ok_or(ov)?, &dm)
            .ok_or(ov)?;
        let (b, c) = QF.solve(&QF.pneg(&lhs), &dms, &a).ok_or(ov)?;
        let bp = QF.deriv(&b).ok_or(ov)?;
        a = QF
            .psub(
                &c,
                &QF.exact(&QF.pmul(&bp, &ds).ok_or(ov)?, &dms).ok_or(ov)?,
            )
            .ok_or(ov)?;
        if !b.is_empty() {
            out.push(Expr::Mul(vec![
                poly_expr(&b, Q::ZERO, &x),
                Expr::recip(poly_expr(&dm, Q::ZERO, &x)),
            ]));
        }
        dm = dm2;
    }
    let (extra, a) = QF.divrem(&a, &ds).ok_or(ov)?;
    out.push(antiderive_poly(&extra, &x).ok_or(ov)?);
    if !a.is_empty() {
        out.push(square_free_part(&a, &ds, &x)?);
    }
    Ok(Expr::Add(out))
}

fn antiderive_poly(p: &P, x: &Expr) -> Option<Expr> {
    let mut up = vec![K::ZERO];
    for (k, &c) in p.iter().enumerate() {
        up.push(K::q(c.a.div(Q::int(k as i128 + 1))?));
    }
    Some(poly_expr(&trim(up), Q::ZERO, x))
}

/// ∫a/d for square-free d: exact partial fractions over the linear and quadratic factors
/// of d, then [`log_part`] for whatever does not split that far.
fn square_free_part(a: &P, d: &P, x: &Expr) -> Result<Expr, Refusal> {
    let ov = Refusal::Overflow;
    let (mut a, mut rest) = (a.clone(), d.clone());
    let mut out = Vec::new();
    for f in small_factors(d) {
        let g = QF.exact(&rest, &f).ok_or(ov)?;
        // s·g + t·f = a, so a/(f·g) = s/f + t/g.
        let (s, t) = QF.solve(&g, &f, &a).ok_or(ov)?;
        let plain = |p: &P| p.iter().map(|k| k.a).collect::<Vec<Q>>();
        if !s.is_empty() {
            out.push(over_small(&plain(&s), &plain(&f), x).ok_or(ov)?);
        }
        (a, rest) = (t, g);
    }
    if !a.is_empty() {
        out.push(log_part(&a, &rest, x)?);
    }
    Ok(Expr::Add(out))
}

/// Monic factors of d over Q of degree 1, then of degree 2. Numerical roots propose the
/// coefficients and exact division confirms them.
fn small_factors(d: &P) -> Vec<P> {
    let z = roots(d);
    let mut rest = d.clone();
    let mut used = vec![false; z.len()];
    let mut out = Vec::new();
    for i in 0..z.len() {
        if z[i].1.abs() > 1e-7 * (1.0 + z[i].0.abs()) {
            continue;
        }
        for c in convergents(z[i].0) {
            let f = vec![K::q(c.neg()), K::ONE];
            if let Some(r) = QF.exact(&rest, &f) {
                (rest, used[i]) = (r, true);
                out.push(f);
                break;
            }
        }
    }
    for i in 0..z.len() {
        for j in i + 1..z.len() {
            if used[i] || used[j] {
                continue;
            }
            let (u, v) = (z[i], z[j]);
            let product = (u.0 * v.0 - u.1 * v.1, u.0 * v.1 + u.1 * v.0);
            if (u.1 + v.1).abs() > 1e-7 || product.1.abs() > 1e-7 * (1.0 + product.0.abs()) {
                continue;
            }
            let hit = convergents(-(u.0 + v.0)).into_iter().find_map(|p| {
                convergents(product.0).into_iter().find_map(|q| {
                    let f = vec![K::q(q), K::q(p), K::ONE];
                    QF.exact(&rest, &f).map(|r| (f, r))
                })
            });
            if let Some((f, r)) = hit {
                rest = r;
                (used[i], used[j]) = (true, true);
                out.push(f);
            }
        }
    }
    out
}

/// ∫a/d for square-free d and deg a < deg d.
///
/// The roots of the Rothstein–Trager resultant are exactly the residues a(r)/d′(r) at the
/// roots r of d, so they are computed numerically and grouped; each group is confirmed by
/// an exact gcd, and the groups must account for every root of d.
fn log_part(a: &P, d: &P, x: &Expr) -> Result<Expr, Refusal> {
    let ov = Refusal::Overflow;
    let d = QF.monic(d).ok_or(ov)?;
    let a = QF
        .pscale(a, QF.inv(K::q(QF_lead(&d))).ok_or(ov)?)
        .ok_or(ov)?;
    let dp = QF.deriv(&d).ok_or(ov)?;
    let n = d.len() - 1;
    let fa: Vec<f64> = a.iter().map(|k| k.a.to_f64()).collect();
    let fdp: Vec<f64> = dp.iter().map(|k| k.a.to_f64()).collect();
    let res: Vec<(f64, f64)> = roots(&d)
        .into_iter()
        .map(|r| cdiv(ceval(&fa, r), ceval(&fdp, r)))
        .collect();
    let close =
        |u: (f64, f64), v: (f64, f64)| (u.0 - v.0).hypot(u.1 - v.1) < 1e-7 * (1.0 + u.0.hypot(u.1));
    let cluster = |i: usize| (0..n).filter(|&j| close(res[j], res[i])).count();
    let mut done = vec![false; n];
    let mut covered = 0;
    let mut out = Vec::new();
    // Rational residues.
    for i in 0..n {
        let (re, im) = res[i];
        if done[i] || im.abs() > 1e-7 * (1.0 + re.abs()) {
            continue;
        }
        // A candidate whose arithmetic overflows is just not the residue.
        let hit = convergents(re).into_iter().find_map(|c| {
            let h = QF.psub(&a, &QF.pscale(&dp, K::q(c))?)?;
            let g = QF.gcd(&d, &h)?;
            (g.len() - 1 == cluster(i)).then_some((c, g))
        });
        if let Some((c, g)) = hit {
            {
                for j in 0..n {
                    if close(res[j], res[i]) {
                        done[j] = true;
                    }
                }
                covered += g.len() - 1;
                out.push(Expr::Mul(vec![
                    Expr::Rat(c),
                    ln_abs(poly_expr(&g, Q::ZERO, x)),
                ]));
            }
        }
    }
    // Conjugate pairs of residues: roots of t² + p·t + q over Q.
    for i in 0..n {
        if done[i] {
            continue;
        }
        for j in 0..n {
            if done[j] || close(res[j], res[i]) {
                continue;
            }
            let (s_re, s_im) = (res[i].0 + res[j].0, res[i].1 + res[j].1);
            let (p_re, p_im) = (
                res[i].0 * res[j].0 - res[i].1 * res[j].1,
                res[i].0 * res[j].1 + res[i].1 * res[j].0,
            );
            let tol = 1e-7 * (1.0 + s_re.abs() + p_re.abs());
            if s_im.abs() > tol || p_im.abs() > tol {
                continue;
            }
            let hit = convergents(-s_re).into_iter().find_map(|p| {
                convergents(p_re)
                    .into_iter()
                    .find_map(|q| quadratic_pair(&a, &d, &dp, p, q, x).map(|e| (e, p, q)))
                    .filter(|((_, deg), _, _)| *deg == cluster(i) && *deg == cluster(j))
            });
            if let Some(((term, deg), _, _)) = hit {
                for k in 0..n {
                    if close(res[k], res[i]) || close(res[k], res[j]) {
                        done[k] = true;
                    }
                }
                covered += 2 * deg;
                out.push(term);
                break;
            }
        }
    }
    if covered != n {
        return Err(Refusal::NotFound);
    }
    Ok(Expr::Add(out))
}

#[allow(non_snake_case)]
fn QF_lead(p: &P) -> Q {
    p.last().map_or(Q::ONE, |k| k.a)
}

fn ceval(c: &[f64], z: (f64, f64)) -> (f64, f64) {
    let mut acc = (0.0, 0.0);
    for &a in c.iter().rev() {
        acc = (acc.0 * z.0 - acc.1 * z.1 + a, acc.0 * z.1 + acc.1 * z.0);
    }
    acc
}

fn cdiv(a: (f64, f64), b: (f64, f64)) -> (f64, f64) {
    let m = b.0 * b.0 + b.1 * b.1;
    ((a.0 * b.0 + a.1 * b.1) / m, (a.1 * b.0 - a.0 * b.1) / m)
}

/// The two roots of t² + p·t + q (irreducible over Q) as α, ᾱ in Q(√disc).
fn quadratic_pair(a: &P, d: &P, dp: &P, p: Q, q: Q, x: &Expr) -> Option<(Expr, usize)> {
    let disc = p.mul(p)?.sub(q.mul(Q::int(4))?)?;
    if disc.is_zero() || (!disc.is_negative() && disc.root(2).is_some()) {
        return None;
    }
    let f = F { d: disc };
    let half = Q::new(1, 2)?;
    let u = p.neg().mul(half)?;
    let alpha = K { a: u, b: half };
    let embed = |p: &P| p.clone();
    let h = f.psub(&embed(a), &f.pscale(&embed(dp), alpha)?)?;
    let g = f.gcd(&embed(d), &h)?;
    if g.len() < 2 {
        return None;
    }
    let deg = g.len() - 1;
    if !disc.is_negative() {
        // α ln|G| + ᾱ ln|Ḡ|
        let gbar: P = g.iter().map(|c| c.conj()).collect();
        return Some((
            Expr::Add(vec![
                Expr::Mul(vec![k_expr(alpha, disc), ln_abs(poly_expr(&g, disc, x))]),
                Expr::Mul(vec![
                    k_expr(alpha.conj(), disc),
                    ln_abs(poly_expr(&gbar, disc, x)),
                ]),
            ]),
            deg,
        ));
    }
    // disc < 0: √disc = i√δ. With G = P + i·B, B = √δ·(b-parts of G):
    // α ln G + ᾱ ln Ḡ = u·ln(P² + B²) + (√δ/2)·LogToAtan(P, B).
    let delta = disc.neg();
    let pr: P = trim(g.iter().map(|c| K::q(c.a)).collect());
    let q0: P = trim(g.iter().map(|c| K::q(c.b)).collect());
    let norm = QF.psub(
        &QF.pmul(&pr, &pr)?,
        &QF.pscale(&QF.pmul(&q0, &q0)?, K::q(disc))?,
    )?;
    let real = F { d: delta };
    let b: P = trim(g.iter().map(|c| K { a: Q::ZERO, b: c.b }).collect());
    let mut terms = vec![Expr::Mul(vec![
        Expr::Rat(u),
        Expr::func(Func::Ln, poly_expr(&norm, Q::ZERO, x)),
    ])];
    let at = log_to_atan(real, &pr, &b, x, 0)?;
    terms.push(Expr::Mul(vec![
        Expr::Rat(half),
        Expr::sqrt(Expr::Rat(delta)),
        at,
    ]));
    Some((Expr::Add(terms), deg))
}

/// Rioboo's conversion (Bronstein, §2.8): a real f with f′ = d/dx i·ln((A + iB)/(A − iB)),
/// as a sum of arctangents of polynomials, so it has no jumps on the real line.
fn log_to_atan(f: F, a: &P, b: &P, x: &Expr, depth: usize) -> Option<Expr> {
    if depth > MAX_ATAN_DEPTH || b.is_empty() {
        return None;
    }
    let atan2 = |num: &P, den: Option<&P>| {
        let arg = match den {
            None => poly_expr(num, f.d, x),
            Some(den) => Expr::Mul(vec![
                poly_expr(num, f.d, x),
                Expr::recip(poly_expr(den, f.d, x)),
            ]),
        };
        Expr::Mul(vec![Expr::int(2), Expr::func(Func::Atan, arg)])
    };
    if let Some(quot) = f.exact(a, b) {
        return Some(atan2(&quot, None));
    }
    if a.len() < b.len() {
        return log_to_atan(f, &f.pneg(b), a, x, depth + 1);
    }
    // B·D − A·C = G
    let (dd, cc, g) = f.ext(b, &f.pneg(a))?;
    let num = f.padd(&f.pmul(a, &dd)?, &f.pmul(b, &cc)?)?;
    let first = if g.len() == 1 {
        atan2(&f.pscale(&num, f.inv(g[0])?)?, None)
    } else {
        atan2(&num, Some(&g))
    };
    Some(Expr::Add(vec![
        first,
        log_to_atan(f, &dd, &cc, x, depth + 1)?,
    ]))
}

/// Continued-fraction convergents of x with denominators up to 10¹², best first, keeping
/// only those within 10⁻⁹ of x: a crude convergent like ⌊x⌋ may be some other residue.
fn convergents(x: f64) -> Vec<Q> {
    let mut out = all_convergents(x);
    out.retain(|q| (q.to_f64() - x).abs() <= 1e-9 * (1.0 + x.abs()));
    out
}

fn all_convergents(x: f64) -> Vec<Q> {
    let mut out = Vec::new();
    if !x.is_finite() || x.abs() > 1e15 {
        return out;
    }
    let (mut h0, mut h1) = (0i128, 1i128);
    let (mut k0, mut k1) = (1i128, 0i128);
    let mut y = x;
    for _ in 0..40 {
        let a = y.floor();
        let ai = a as i128;
        let (h, k) = (ai * h1 + h0, ai * k1 + k0);
        if k > 1_000_000_000_000 || h.abs() > 1_000_000_000_000_000 {
            break;
        }
        if let Some(q) = Q::new(h, k) {
            out.push(q);
        }
        (h0, h1, k0, k1) = (h1, h, k1, k);
        let frac = y - a;
        if frac.abs() < 1e-15 {
            break;
        }
        y = 1.0 / frac;
    }
    out.reverse(); // best approximations first
    out
}

/// All complex roots of a monic polynomial over Q, by Durand–Kerner, then Newton polishing.
fn roots(s: &P) -> Vec<(f64, f64)> {
    let c: Vec<f64> = s.iter().map(|k| k.a.to_f64()).collect();
    let n = c.len() - 1;
    let radius = 1.0 + c[..n].iter().fold(0.0f64, |m, v| m.max(v.abs()));
    let mut z: Vec<(f64, f64)> = (0..n)
        .map(|k| {
            let th = 2.0 * std::f64::consts::PI * k as f64 / n as f64 + 0.4;
            (radius * 0.5 * th.cos(), radius * 0.5 * th.sin())
        })
        .collect();
    let eval = |z| ceval(&c, z);
    for _ in 0..800 {
        let mut moved = 0.0f64;
        for i in 0..n {
            let mut den = (1.0, 0.0);
            for j in 0..n {
                if i != j {
                    let d = (z[i].0 - z[j].0, z[i].1 - z[j].1);
                    den = (den.0 * d.0 - den.1 * d.1, den.0 * d.1 + den.1 * d.0);
                }
            }
            let step = cdiv(eval(z[i]), den);
            if step.0.is_finite() && step.1.is_finite() {
                z[i] = (z[i].0 - step.0, z[i].1 - step.1);
                moved = moved.max(step.0.hypot(step.1));
            }
        }
        if moved < 1e-15 {
            break;
        }
    }
    z
}

fn ln_abs(e: Expr) -> Expr {
    Expr::func(Func::Ln, Expr::func(Func::Abs, e))
}

fn k_expr(k: K, d: Q) -> Expr {
    if k.b.is_zero() || d.is_zero() {
        return Expr::Rat(k.a);
    }
    Expr::Add(vec![
        Expr::Rat(k.a),
        Expr::Mul(vec![Expr::Rat(k.b), Expr::sqrt(Expr::Rat(d))]),
    ])
}

fn poly_expr(p: &P, d: Q, x: &Expr) -> Expr {
    Expr::Add(
        p.iter()
            .enumerate()
            .filter(|(_, c)| !c.is_zero())
            .map(|(k, &c)| {
                Expr::Mul(vec![
                    k_expr(c, d),
                    Expr::pow(x.clone(), Expr::int(k as i128)),
                ])
            })
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn qs(v: &[i128]) -> Vec<Q> {
        v.iter().map(|&n| Q::int(n)).collect()
    }

    #[test]
    fn gcd_is_monic_and_exact() {
        // gcd((x − 1)(x + 2), (x − 1)(3x + 5)) = x − 1
        let a = from_q(&qs(&[-2, 1, 1]));
        let b = from_q(&qs(&[-5, 2, 3]));
        assert_eq!(QF.gcd(&a, &b).unwrap(), from_q(&qs(&[-1, 1])));
    }

    #[test]
    fn refuses_cubic_irrational_residues() {
        // ∫1/(x³ − 2) needs cube roots of 2 in its coefficients.
        assert_eq!(
            integrate(&qs(&[1]), &qs(&[-2, 0, 0, 1]), "x").unwrap_err(),
            Refusal::NotFound
        );
    }
}
