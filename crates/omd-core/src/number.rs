//! Exact integer arithmetic for the number views: Euclid with every step, Bézout
//! coefficients, modular inverses and powers, the Chinese remainder theorem, factorisation
//! (deterministic Miller–Rabin and Pollard's rho below 2⁶³) and a sieve.

use crate::error::{Error, Result};

pub const MAX_FACTOR: u64 = 1 << 63;
pub const MAX_SIEVE: usize = 250_000;

/// Euclid's algorithm: each step `a = q·b + r`.
pub fn euclid(mut a: i128, mut b: i128) -> Vec<(i128, i128, i128, i128)> {
    a = a.abs();
    b = b.abs();
    let mut steps = Vec::new();
    while b != 0 {
        let (q, r) = (a / b, a % b);
        steps.push((a, q, b, r));
        a = b;
        b = r;
    }
    steps
}

/// (g, x, y) with a·x + b·y = g = gcd(a, b) ≥ 0.
pub fn bezout(a: i128, b: i128) -> (i128, i128, i128) {
    let (mut r0, mut r1) = (a, b);
    let (mut s0, mut s1) = (1i128, 0i128);
    let (mut t0, mut t1) = (0i128, 1i128);
    while r1 != 0 {
        let q = r0.div_euclid(r1);
        (r0, r1) = (r1, r0 - q * r1);
        (s0, s1) = (s1, s0 - q * s1);
        (t0, t1) = (t1, t0 - q * t1);
    }
    if r0 < 0 {
        (-r0, -s0, -t0)
    } else {
        (r0, s0, t0)
    }
}

pub fn modinv(a: i128, m: i128) -> Option<i128> {
    if m <= 1 {
        return None;
    }
    let (g, x, _) = bezout(a.rem_euclid(m), m);
    (g == 1).then(|| x.rem_euclid(m))
}

fn mulmod(a: u128, b: u128, m: u128) -> u128 {
    // Operands are below 2⁶³ here, so the product fits in u128.
    a * b % m
}

/// Square-and-multiply, recording (bit, accumulator) after each bit from the top.
pub fn modpow(base: u64, exp: u64, m: u64) -> (u64, Vec<(u8, u64)>) {
    if m == 1 {
        return (0, Vec::new());
    }
    let m = m as u128;
    let b = base as u128 % m;
    let mut acc = 1u128;
    let mut steps = Vec::new();
    if exp == 0 {
        return (1, steps);
    }
    for i in (0..64 - exp.leading_zeros()).rev() {
        acc = mulmod(acc, acc, m);
        let bit = (exp >> i & 1) as u8;
        if bit == 1 {
            acc = mulmod(acc, b, m);
        }
        steps.push((bit, acc as u64));
    }
    (acc as u64, steps)
}

/// x ≡ rᵢ (mod mᵢ). Returns (x, M) with 0 ≤ x < M, or None when inconsistent or too large.
pub fn crt(rs: &[(i128, i128)]) -> Result<Option<(i128, i128)>> {
    let mut x = 0i128;
    let mut m = 1i128;
    for &(r, mi) in rs {
        if mi <= 0 {
            return Err(Error::invalid("Moduli must be positive"));
        }
        let (g, p, _) = bezout(m, mi);
        if (r - x).rem_euclid(g) != 0 {
            return Ok(None);
        }
        let l = m / g;
        let lcm = l
            .checked_mul(mi)
            .filter(|v| *v < 1i128 << 62)
            .ok_or_else(|| Error::budget("The combined modulus is too large"))?;
        let k = ((r - x) / g).rem_euclid(mi / g) * p.rem_euclid(mi / g) % (mi / g);
        x = (x + m * k).rem_euclid(lcm);
        m = lcm;
    }
    Ok(Some((x, m)))
}

pub fn is_prime(n: u64) -> bool {
    if n < 2 {
        return false;
    }
    for p in [2u64, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37] {
        if n.is_multiple_of(p) {
            return n == p;
        }
    }
    let (mut d, mut s) = (n - 1, 0);
    while d % 2 == 0 {
        d /= 2;
        s += 1;
    }
    let n128 = n as u128;
    // These bases are deterministic for every n < 3.3·10²⁴.
    'witness: for a in [2u64, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37] {
        let mut x = modpow(a, d, n).0 as u128;
        if x == 1 || x == n128 - 1 {
            continue;
        }
        for _ in 1..s {
            x = mulmod(x, x, n128);
            if x == n128 - 1 {
                continue 'witness;
            }
        }
        return false;
    }
    true
}

fn gcd(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

fn rho(n: u64) -> u64 {
    if n.is_multiple_of(2) {
        return 2;
    }
    let n128 = n as u128;
    let mut c = 1u64;
    loop {
        let f = |x: u64| ((mulmod(x as u128, x as u128, n128) + c as u128) % n128) as u64;
        let (mut x, mut y, mut d) = (2u64, 2u64, 1u64);
        while d == 1 {
            x = f(x);
            y = f(f(y));
            d = gcd(x.abs_diff(y), n);
        }
        if d != n {
            return d;
        }
        c += 1;
    }
}

/// Prime factorisation as (prime, exponent), ascending.
pub fn factor(n: u64) -> Result<Vec<(u64, u32)>> {
    if n == 0 || n >= MAX_FACTOR {
        return Err(Error::invalid("Factor a whole number from 1 to 2^63 − 1"));
    }
    let mut ps = Vec::new();
    let mut stack = vec![n];
    while let Some(m) = stack.pop() {
        if m == 1 {
            continue;
        }
        if is_prime(m) {
            ps.push(m);
            continue;
        }
        let mut small = None;
        for p in 2..1000u64 {
            if p * p > m {
                break;
            }
            if m % p == 0 {
                small = Some(p);
                break;
            }
        }
        let d = small.unwrap_or_else(|| rho(m));
        stack.push(d);
        stack.push(m / d);
    }
    ps.sort_unstable();
    let mut out: Vec<(u64, u32)> = Vec::new();
    for p in ps {
        match out.last_mut() {
            Some((q, e)) if *q == p => *e += 1,
            _ => out.push((p, 1)),
        }
    }
    Ok(out)
}

pub fn sieve(n: usize) -> Vec<u32> {
    let mut is = vec![true; n + 1];
    let mut out = Vec::new();
    for i in 2..=n {
        if is[i] {
            out.push(i as u32);
            let mut j = i * i;
            while j <= n {
                is[j] = false;
                j += i;
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn euclid_bezout_and_inverses() {
        let s = euclid(240, 46);
        assert_eq!(s.last().unwrap().2, 2);
        for (a, b) in [(240, 46), (-12, 18), (17, 0), (0, 5), (1071, 462)] {
            let (g, x, y) = bezout(a, b);
            assert_eq!(a * x + b * y, g);
        }
        assert_eq!(modinv(3, 11), Some(4));
        assert_eq!(modinv(6, 9), None);
        assert_eq!(modpow(4, 13, 497).0, 445);
        assert_eq!(crt(&[(2, 3), (3, 5), (2, 7)]).unwrap(), Some((23, 105)));
        assert_eq!(crt(&[(1, 4), (2, 6)]).unwrap(), None);
        assert_eq!(crt(&[(1, 4), (3, 6)]).unwrap(), Some((9, 12)));
    }

    #[test]
    fn factors_multiply_back() {
        for n in [
            1u64,
            2,
            97,
            360,
            600851475143,
            9_223_372_036_854_775_783,
            4_611_686_014_132_420_609,
        ] {
            let f = factor(n).unwrap();
            let back: u128 = f.iter().map(|&(p, e)| (p as u128).pow(e)).product();
            assert_eq!(back, n as u128);
            assert!(f.iter().all(|&(p, _)| is_prime(p)));
        }
        assert_eq!(sieve(30), vec![2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
    }
}
