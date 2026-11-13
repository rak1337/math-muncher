//! Ramanujan's corner: integer partitions (exact, with the Hardy–Ramanujan estimate),
//! numbers that are sums of two cubes in more than one way, and his 1914 series for 1/π
//! carried out in fixed-point decimal so the digits it gains per term can be counted.

use crate::error::{Error, Result};

pub const MAX_PARTITION_N: usize = 1000;
pub const MAX_PARTITION_LIST: usize = 12;
pub const MAX_TAXICAB: u64 = 100_000_000;
/// The most sums one answer lists; every one below the largest limit fits.
pub const MAX_TAXICAB_LIST: usize = 600;
pub const MAX_PI_TERMS: usize = 14;

/// p(0), p(1), …, p(n) by Euler's pentagonal number recurrence. Exact: p(1000) < 2^127.
pub fn partitions(n: usize) -> Result<Vec<i128>> {
    if n > MAX_PARTITION_N {
        return Err(Error::budget(format!(
            "n must be at most {MAX_PARTITION_N}"
        )));
    }
    let mut p = vec![0i128; n + 1];
    p[0] = 1;
    for m in 1..=n {
        let mut s = 0i128;
        for k in 1.. {
            let g1 = k * (3 * k - 1) / 2;
            if g1 > m {
                break;
            }
            let sign = if k % 2 == 1 { 1 } else { -1 };
            s += sign * p[m - g1];
            let g2 = k * (3 * k + 1) / 2;
            if g2 <= m {
                s += sign * p[m - g2];
            }
        }
        p[m] = s;
    }
    Ok(p)
}

/// Every partition of n, largest part first, in reverse lexicographic order.
pub fn partition_list(n: usize) -> Result<Vec<Vec<u32>>> {
    if n > MAX_PARTITION_LIST {
        return Err(Error::budget(format!(
            "Listing needs n ≤ {MAX_PARTITION_LIST}"
        )));
    }
    fn go(left: u32, max: u32, cur: &mut Vec<u32>, out: &mut Vec<Vec<u32>>) {
        if left == 0 {
            out.push(cur.clone());
            return;
        }
        for k in (1..=left.min(max)).rev() {
            cur.push(k);
            go(left - k, k, cur, out);
            cur.pop();
        }
    }
    let mut out = Vec::new();
    go(n as u32, n as u32, &mut Vec::new(), &mut out);
    Ok(out)
}

/// Hardy and Ramanujan's leading term, p(n) ~ e^(π√(2n/3)) / (4n√3).
pub fn hardy_ramanujan(n: usize) -> f64 {
    if n == 0 {
        return 1.0;
    }
    let n = n as f64;
    (std::f64::consts::PI * (2.0 * n / 3.0).sqrt()).exp() / (4.0 * n * 3f64.sqrt())
}

/// A number and every way of writing it as a³ + b³.
pub type CubeSums = (u64, Vec<(u64, u64)>);

/// Numbers up to `limit` that are a³ + b³ (0 < a ≤ b) in at least two ways, smallest first.
pub fn taxicab(limit: u64) -> Result<Vec<CubeSums>> {
    if !(2..=MAX_TAXICAB).contains(&limit) {
        return Err(Error::budget(format!(
            "limit must be from 2 to {MAX_TAXICAB}"
        )));
    }
    let mut sums = Vec::new();
    let mut a = 1u64;
    while 2 * a * a * a <= limit {
        let mut b = a;
        while a * a * a + b * b * b <= limit {
            sums.push((a * a * a + b * b * b, a, b));
            b += 1;
        }
        a += 1;
    }
    sums.sort_unstable();
    let mut out: Vec<CubeSums> = Vec::new();
    let mut i = 0;
    while i < sums.len() {
        let mut j = i + 1;
        while j < sums.len() && sums[j].0 == sums[i].0 {
            j += 1;
        }
        if j - i >= 2 {
            out.push((sums[i].0, sums[i..j].iter().map(|s| (s.1, s.2)).collect()));
        }
        i = j;
    }
    Ok(out)
}

// ---------- fixed-point decimals for the π series ----------

const BASE: u64 = 1_000_000_000;

/// A non-negative number as base-10⁹ limbs: limb 0 is the integer part, the rest the fraction.
#[derive(Clone, Debug)]
struct Fixed(Vec<u64>);

impl Fixed {
    fn zero(len: usize) -> Fixed {
        Fixed(vec![0; len])
    }
    fn int(v: u64, len: usize) -> Fixed {
        let mut f = Fixed::zero(len);
        f.0[0] = v;
        f
    }
    fn from_f64(mut v: f64, len: usize) -> Fixed {
        let mut f = Fixed::zero(len);
        for limb in f.0.iter_mut().take(3) {
            let w = v.floor();
            *limb = w as u64;
            v = (v - w) * BASE as f64;
        }
        f
    }
    fn mul_small(&self, m: u64) -> Fixed {
        let mut out = self.0.clone();
        let mut carry = 0u64;
        for limb in out.iter_mut().rev() {
            let v = *limb * m + carry;
            *limb = v % BASE;
            carry = v / BASE;
        }
        out[0] += carry * BASE;
        Fixed(out)
    }
    fn div_small(&self, d: u64) -> Fixed {
        let mut out = self.0.clone();
        let mut rem = 0u64;
        for limb in out.iter_mut() {
            let v = rem * BASE + *limb;
            *limb = v / d;
            rem = v % d;
        }
        Fixed(out)
    }
    fn add(&self, o: &Fixed) -> Fixed {
        let mut out = self.0.clone();
        let mut carry = 0;
        for i in (0..out.len()).rev() {
            let v = out[i] + o.0[i] + carry;
            if i > 0 {
                out[i] = v % BASE;
                carry = v / BASE;
            } else {
                out[i] = v;
            }
        }
        Fixed(out)
    }
    /// self − o, for self ≥ o.
    fn sub(&self, o: &Fixed) -> Fixed {
        let mut out = self.0.clone();
        let mut borrow = 0i64;
        for i in (0..out.len()).rev() {
            let mut v = out[i] as i64 - o.0[i] as i64 - borrow;
            if v < 0 && i > 0 {
                v += BASE as i64;
                borrow = 1;
            } else {
                borrow = 0;
            }
            out[i] = v.max(0) as u64;
        }
        Fixed(out)
    }
    fn mul(&self, o: &Fixed) -> Fixed {
        let n = self.0.len();
        let mut acc = vec![0u128; 2 * n];
        for (i, &a) in self.0.iter().enumerate() {
            if a == 0 {
                continue;
            }
            for (j, &b) in o.0.iter().enumerate() {
                acc[i + j] += a as u128 * b as u128;
            }
        }
        let mut carry = 0u128;
        for v in acc.iter_mut().rev() {
            let w = *v + carry;
            *v = w % BASE as u128;
            carry = w / BASE as u128;
        }
        acc[0] += carry * BASE as u128;
        Fixed(acc[..n].iter().map(|&v| v as u64).collect())
    }
    /// 1/x by Newton's iteration z ← z(2 − xz), seeded from floating point.
    fn recip(&self, seed: f64) -> Fixed {
        let n = self.0.len();
        let two = Fixed::int(2, n);
        let mut z = Fixed::from_f64(1.0 / seed, n);
        for _ in 0..12 {
            z = z.mul(&two.sub(&self.mul(&z)));
        }
        z
    }
    fn digits(&self, places: usize) -> String {
        let mut s = format!("{}.", self.0[0]);
        for limb in &self.0[1..] {
            s.push_str(&format!("{limb:09}"));
        }
        let point = s.find('.').unwrap_or(0);
        s.truncate(point + 1 + places);
        s
    }
}

/// π from the first k + 1 terms of Ramanujan's series, for k = 0 … terms − 1, to `places`
/// decimals, each with the number of its decimals that agree with the full value.
pub fn ramanujan_pi(terms: usize, places: usize) -> Result<Vec<(String, usize)>> {
    if terms == 0 || terms > MAX_PI_TERMS {
        return Err(Error::budget(format!(
            "terms must be from 1 to {MAX_PI_TERMS}"
        )));
    }
    if !(8..=120).contains(&places) {
        return Err(Error::invalid("places must be from 8 to 120"));
    }
    // Two guard limbs, and two terms more than shown for the reference value.
    let len = places / 9 + 4;
    // 1/√2 by z ← z(3 − 2z²)/2, then √2 = 2z.
    let three = Fixed::int(3, len);
    let mut z = Fixed::from_f64(std::f64::consts::FRAC_1_SQRT_2, len);
    for _ in 0..12 {
        z = z.mul(&three.sub(&z.mul(&z).mul_small(2))).div_small(2);
    }
    let sqrt2 = z.mul_small(2);
    // π = 9801 / (2√2 · S). S is within 3·10⁻⁸ of 1103 after any number of terms, which is
    // close enough to seed Newton's iteration.
    let estimate = |sum: &Fixed| {
        let denom = sqrt2.mul(sum).mul_small(2);
        denom
            .recip(1103.0 * 2.0 * std::f64::consts::SQRT_2)
            .mul_small(9801)
    };
    let mut t = Fixed::int(1, len);
    let mut sum = Fixed::zero(len);
    let mut partials = Vec::new();
    for k in 0..terms + 2 {
        if k > 0 {
            let k4 = 4 * k as u64;
            for f in [k4, k4 - 1, k4 - 2, k4 - 3] {
                t = t.mul_small(f);
            }
            for _ in 0..4 {
                t = t.div_small(k as u64).div_small(396);
            }
        }
        let c = 1103 + 26390 * k as u64;
        sum = sum.add(&t.mul_small(c));
        partials.push(estimate(&sum));
    }
    let truth = partials.last().expect("terms").digits(places);
    Ok(partials[..terms]
        .iter()
        .map(|p| {
            let s = p.digits(places);
            let agree = s
                .chars()
                .zip(truth.chars())
                .take_while(|(a, b)| a == b)
                .count();
            (s, agree.saturating_sub(2))
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partitions_match_known_values() {
        let p = partitions(200).unwrap();
        assert_eq!(&p[..11], &[1, 1, 2, 3, 5, 7, 11, 15, 22, 30, 42]);
        assert_eq!(p[100], 190_569_292);
        assert_eq!(p[200], 3_972_999_029_388);
        let big = partitions(1000).unwrap();
        assert_eq!(big[1000].to_string(), "24061467864032622473692149727991");
    }

    #[test]
    fn listing_agrees_with_the_count_and_ramanujans_congruences_hold() {
        let p = partitions(MAX_PARTITION_LIST).unwrap();
        for (n, &count) in p.iter().enumerate() {
            let l = partition_list(n).unwrap();
            assert_eq!(l.len() as i128, count);
            assert!(l.iter().all(|x| x.iter().sum::<u32>() == n as u32));
        }
        let p = partitions(720).unwrap();
        for k in 0..100 {
            assert_eq!(p[5 * k + 4] % 5, 0);
            assert_eq!(p[7 * k + 5] % 7, 0);
        }
    }

    #[test]
    fn taxicab_finds_1729_and_the_first_three_way_sum() {
        let t = taxicab(MAX_TAXICAB).unwrap();
        assert_eq!(t[0], (1729, vec![(1, 12), (9, 10)]));
        assert_eq!(t[1].0, 4104);
        let three = t.iter().find(|(_, ways)| ways.len() >= 3).unwrap();
        assert_eq!(three.0, 87_539_319);
        assert!(
            t.len() <= MAX_TAXICAB_LIST,
            "{} sums do not all fit the list",
            t.len()
        );
    }

    #[test]
    fn ramanujan_series_gains_about_eight_digits_a_term() {
        const PI: &str = "3.14159265358979323846264338327950288419716939937510582097494459230781640628620899862803482534211706798214808651328230664709384";
        let r = ramanujan_pi(6, 100).unwrap();
        for (s, ok) in &r {
            assert!(PI.starts_with(&s[..2 + ok]), "{s} claims {ok}");
        }
        assert_eq!(r[0].1, 6);
        for w in r.windows(2) {
            assert!(
                w[1].1 >= w[0].1 + 7,
                "{:?}",
                r.iter().map(|x| x.1).collect::<Vec<_>>()
            );
        }
        assert!(r[5].1 >= 47);
    }
}
