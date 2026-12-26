//! Exact rationals over `i128`. Every operation is checked: overflow yields `None`
//! so callers can fall back to floating point and say so, instead of wrapping silently.

#![allow(clippy::should_implement_trait)] // checked: these return Option, unlike std::ops

use std::cmp::Ordering;
use std::fmt;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Q {
    n: i128,
    d: i128,
}

pub(crate) fn gcd(mut a: i128, mut b: i128) -> i128 {
    a = a.abs();
    b = b.abs();
    while b != 0 {
        let t = a % b;
        a = b;
        b = t;
    }
    a
}

impl Q {
    pub const ZERO: Q = Q { n: 0, d: 1 };
    pub const ONE: Q = Q { n: 1, d: 1 };
    pub const MINUS_ONE: Q = Q { n: -1, d: 1 };

    pub fn new(n: i128, d: i128) -> Option<Q> {
        if d == 0 || n == i128::MIN || d == i128::MIN {
            return None;
        }
        let g = gcd(n, d).max(1);
        let (mut n, mut d) = (n / g, d / g);
        if d < 0 {
            n = -n;
            d = -d;
        }
        Some(Q { n, d })
    }

    pub fn int(n: i128) -> Q {
        Q { n, d: 1 }
    }

    pub fn numer(self) -> i128 {
        self.n
    }
    pub fn denom(self) -> i128 {
        self.d
    }
    pub fn is_zero(self) -> bool {
        self.n == 0
    }
    pub fn is_one(self) -> bool {
        self.n == 1 && self.d == 1
    }
    pub fn is_int(self) -> bool {
        self.d == 1
    }
    pub fn is_negative(self) -> bool {
        self.n < 0
    }
    pub fn as_int(self) -> Option<i128> {
        self.is_int().then_some(self.n)
    }

    pub fn to_f64(self) -> f64 {
        self.n as f64 / self.d as f64
    }

    /// Parses a decimal literal such as `12`, `0.125` or `3.` exactly.
    pub fn parse_decimal(text: &str) -> Option<Q> {
        let (whole, frac) = match text.split_once('.') {
            Some((w, f)) => (w, f),
            None => (text, ""),
        };
        if whole.is_empty() && frac.is_empty() {
            return None;
        }
        if frac.len() > 30 || whole.len() > 36 {
            return None;
        }
        let digits = format!("{whole}{frac}");
        let n: i128 = if digits.is_empty() {
            0
        } else {
            digits.parse().ok()?
        };
        let d = 10i128.checked_pow(frac.len() as u32)?;
        Q::new(n, d)
    }

    pub fn neg(self) -> Q {
        Q {
            n: -self.n,
            d: self.d,
        }
    }
    pub fn abs(self) -> Q {
        Q {
            n: self.n.abs(),
            d: self.d,
        }
    }

    pub fn add(self, o: Q) -> Option<Q> {
        let g = gcd(self.d, o.d);
        let l = (self.d / g).checked_mul(o.d)?;
        let a = self.n.checked_mul(l / self.d)?;
        let b = o.n.checked_mul(l / o.d)?;
        Q::new(a.checked_add(b)?, l)
    }
    pub fn sub(self, o: Q) -> Option<Q> {
        self.add(o.neg())
    }
    pub fn mul(self, o: Q) -> Option<Q> {
        let g1 = gcd(self.n, o.d).max(1);
        let g2 = gcd(o.n, self.d).max(1);
        let n = (self.n / g1).checked_mul(o.n / g2)?;
        let d = (self.d / g2).checked_mul(o.d / g1)?;
        Q::new(n, d)
    }
    pub fn recip(self) -> Option<Q> {
        Q::new(self.d, self.n)
    }
    pub fn div(self, o: Q) -> Option<Q> {
        self.mul(o.recip()?)
    }

    /// Integer power. Negative exponents invert; `0^negative` is `None` (undefined).
    pub fn pow_int(self, e: i128) -> Option<Q> {
        if e.unsigned_abs() > 4096 {
            return None;
        }
        let mut base = if e < 0 { self.recip()? } else { self };
        let mut k = e.unsigned_abs();
        let mut acc = Q::ONE;
        while k > 0 {
            if k & 1 == 1 {
                acc = acc.mul(base)?;
            }
            k >>= 1;
            if k > 0 {
                base = base.mul(base)?;
            }
        }
        Some(acc)
    }

    /// Exact real `q`-th root when one exists (odd roots of negatives included).
    pub fn root(self, q: u32) -> Option<Q> {
        if q == 0 {
            return None;
        }
        if self.n < 0 && q.is_multiple_of(2) {
            return None;
        }
        let n = int_root(self.n.unsigned_abs(), q)?;
        let d = int_root(self.d.unsigned_abs(), q)?;
        let sign = if self.n < 0 { -1 } else { 1 };
        Q::new(sign * n as i128, d as i128)
    }

    /// Exact `self^(p/q)` when the result is rational.
    pub fn pow_rational(self, e: Q) -> Option<Q> {
        if e.d > 64 {
            return None;
        }
        self.root(e.d as u32)?.pow_int(e.n)
    }
}

fn int_root(v: u128, q: u32) -> Option<u128> {
    if v < 2 || q == 1 {
        return Some(v);
    }
    let guess = (v as f64).powf(1.0 / q as f64).round() as u128;
    (guess.saturating_sub(1)..=guess + 1).find(|c| c.checked_pow(q) == Some(v))
}

impl PartialOrd for Q {
    fn partial_cmp(&self, o: &Q) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Q {
    fn cmp(&self, o: &Q) -> Ordering {
        match (self.n.checked_mul(o.d), o.n.checked_mul(self.d)) {
            (Some(a), Some(b)) => a.cmp(&b),
            _ => self.to_f64().total_cmp(&o.to_f64()),
        }
    }
}

impl fmt::Display for Q {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.d == 1 {
            write!(f, "{}", self.n)
        } else {
            write!(f, "{}/{}", self.n, self.d)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalises_and_compares() {
        assert_eq!(Q::new(6, -8), Q::new(-3, 4));
        assert!(Q::new(1, 3).unwrap() < Q::new(1, 2).unwrap());
        assert_eq!(Q::parse_decimal("0.125"), Q::new(1, 8));
        assert_eq!(Q::parse_decimal("3."), Some(Q::int(3)));
    }

    #[test]
    fn exact_roots_and_overflow() {
        assert_eq!(
            Q::int(8).pow_rational(Q::new(2, 3).unwrap()),
            Some(Q::int(4))
        );
        assert_eq!(Q::int(-27).root(3), Some(Q::int(-3)));
        assert_eq!(Q::int(-4).root(2), None);
        assert_eq!(Q::int(2).root(2), None);
        assert_eq!(Q::int(10).pow_int(200), None);
        assert_eq!(Q::ZERO.pow_int(-1), None);
    }
}
