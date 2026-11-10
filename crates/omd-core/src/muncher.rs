//! Math Muncher rounds: a target and a grid of tiles, some of which match it.
//!
//! Generators only *propose* tiles, with decoys built from common mistakes
//! (adding denominators, `2·6` for `2⁶`, forgetting the chain rule). Whether a tile
//! matches is then decided by the engine itself: exact rational arithmetic for the
//! number tiers and symbolic differentiation plus an equivalence check for
//! derivatives. A generator bug can produce a dull round, never a wrong answer key.
//! Rounds are reproducible from `(seed, tier, level, count)`.

use crate::calculus::derivative;
use crate::equiv::{Verdict, equivalent};
use crate::error::{Error, Result};
use crate::expr::{Expr, Func};
use crate::json::Json;
use crate::print::{to_latex, to_mathml, to_text};
use crate::random::Rng;
use crate::rational::Q;
use crate::simplify::simplify;

pub const TIERS: [&str; 5] = ["sums", "products", "fractions", "powers", "derivatives"];

#[derive(Clone, Debug)]
pub struct Tile {
    pub expr: Expr,
    pub correct: bool,
    /// What the tile actually is: its value, or its derivative.
    pub reveal: Expr,
}

#[derive(Clone, Debug)]
pub struct Round {
    pub tier: &'static str,
    pub level: u32,
    /// `equals` (tile value = target) or `derivative` (tile′ = target).
    pub rule: &'static str,
    pub target: Expr,
    pub tiles: Vec<Tile>,
}

fn n(v: i64) -> Expr {
    Expr::int(v as i128)
}
fn add(xs: Vec<Expr>) -> Expr {
    Expr::Add(xs)
}
fn mul(xs: Vec<Expr>) -> Expr {
    Expr::Mul(xs)
}
fn sub(a: Expr, b: Expr) -> Expr {
    add(vec![a, Expr::negated(b)])
}
/// `a/b` as written, unreduced.
fn frac(a: i64, b: i64) -> Expr {
    mul(vec![n(a), Expr::pow(n(b), n(-1))])
}
fn pw(b: Expr, e: Expr) -> Expr {
    Expr::pow(b, e)
}
fn x() -> Expr {
    Expr::var("x")
}

type Propose = fn(&mut Rng, u32, &Target, bool) -> Option<Expr>;

/// What the generator chose to aim at, with whatever it needs to make tiles.
struct Target {
    expr: Expr,
    value: Option<Q>,
    /// Integers that describe the target, per tier (factors, base/exponent, …).
    parts: Vec<i64>,
    /// For derivatives: the function whose derivative is the target.
    antiderivative: Option<Expr>,
}

pub fn round(seed: u64, tier: &str, level: u32, count: usize) -> Result<Round> {
    let level = level.clamp(1, 5);
    let count = count.clamp(6, 36);
    let (tier, rule, propose): (&'static str, &'static str, Propose) = match tier {
        "sums" => ("sums", "equals", sums),
        "products" => ("products", "equals", products),
        "fractions" => ("fractions", "equals", fractions),
        "powers" => ("powers", "equals", powers),
        "derivatives" => ("derivatives", "derivative", derivatives),
        other => {
            return Err(Error::invalid(format!(
                "Unknown tier \"{other}\"; expected one of {}",
                TIERS.join(", ")
            )));
        }
    };
    let mut rng = Rng::new(seed ^ (level as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ hash(tier));
    let target = pick_target(&mut rng, tier, level);
    let want_correct = (count * 2).div_ceil(5); // about 40 %
    let mut tiles: Vec<Tile> = Vec::with_capacity(count);
    let mut seen: Vec<String> = Vec::new();
    let mut correct = 0;
    for attempt in 0..count * 60 {
        if tiles.len() == count {
            break;
        }
        let aim = correct < want_correct
            && (tiles.len() - correct >= count - want_correct || rng.chance(0.5));
        // Late in the search accept whatever verifies, so a round always fills.
        let strict = attempt < count * 40;
        let Some(e) = propose(&mut rng, level, &target, aim) else {
            continue;
        };
        let text = to_text(&e);
        if seen.contains(&text) || e.node_count() > 40 {
            continue;
        }
        let Some((is, reveal)) = judge(&e, &target, rule) else {
            continue;
        };
        if strict && is != aim {
            continue;
        }
        if is && correct >= want_correct && strict {
            continue;
        }
        seen.push(text);
        correct += is as usize;
        tiles.push(Tile {
            expr: e,
            correct: is,
            reveal,
        });
    }
    rng.shuffle(&mut tiles);
    Ok(Round {
        tier,
        level,
        rule,
        target: target.expr,
        tiles,
    })
}

fn hash(s: &str) -> u64 {
    s.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| {
        (h ^ b as u64).wrapping_mul(0x100_0000_01b3)
    })
}

/// Decides a tile with the engine. `None` when the engine cannot decide it cleanly.
fn judge(e: &Expr, t: &Target, rule: &str) -> Option<(bool, Expr)> {
    if rule == "derivative" {
        let d = derivative(e, "x");
        return match equivalent(&d, &t.expr).ok()? {
            Verdict::Identical => Some((true, d)),
            Verdict::Different { .. } => Some((false, d)),
            _ => None,
        };
    }
    let s = simplify(e);
    let v = s.as_rat()?;
    Some((Some(v) == t.value, s))
}

fn pick_target(rng: &mut Rng, tier: &str, level: u32) -> Target {
    let l = level as i64;
    let plain = |v: i64, parts: Vec<i64>| Target {
        expr: n(v),
        value: Some(Q::int(v as i128)),
        parts,
        antiderivative: None,
    };
    match tier {
        "sums" => plain(rng.int(6, 10 + 8 * l), vec![]),
        "products" => {
            // Prefer targets with more than one factor pair: 12, 24, 36 over 14.
            let mut best = (0, 0);
            for _ in 0..64 {
                if best.1 >= 2 {
                    break;
                }
                let v = rng.int(2, 4 + l) * rng.int(2, 5 + l);
                let pairs = (2..v).filter(|d| v % d == 0 && d * d <= v).count();
                if pairs > best.1 {
                    best = (v, pairs);
                }
            }
            plain(best.0, vec![])
        }
        "fractions" => {
            let q = rng.int(2, 4 + 2 * l);
            let mut p = rng.int(1, q - 1);
            while gcd(p, q) != 1 {
                p = rng.int(1, q - 1);
            }
            Target {
                expr: frac(p, q),
                value: Q::new(p as i128, q as i128),
                parts: vec![p, q],
                antiderivative: None,
            }
        }
        "powers" => {
            let options: Vec<(i64, i64)> = (2..=3 + l)
                .flat_map(|b| (2..=3 + l).map(move |e| (b, e)))
                .filter(|&(b, e)| {
                    e >= 3
                        && b.checked_pow(e as u32)
                            .is_some_and(|v| (16..=1024).contains(&v))
                })
                .collect();
            let &(b, e) = rng.pick(&options);
            plain(b.pow(e as u32), vec![b, e])
        }
        _ => {
            let f = antiderivative_template(rng, level);
            Target {
                expr: derivative(&f, "x"),
                value: None,
                parts: vec![],
                antiderivative: Some(f),
            }
        }
    }
}

fn gcd(a: i64, b: i64) -> i64 {
    if b == 0 { a.abs() } else { gcd(b, a % b) }
}

fn sums(rng: &mut Rng, _l: u32, t: &Target, aim: bool) -> Option<Expr> {
    let v = t.value?.numer() as i64;
    let a = rng.int(1, (v - 1).max(1));
    Some(if aim {
        match rng.int(0, 3) {
            0 => add(vec![n(a), n(v - a)]),
            1 if v > 3 => {
                let b = rng.int(1, (v - a - 1).max(1));
                add(vec![n(a), n(b), n(v - a - b)])
            }
            2 => sub(n(v + a), n(a)),
            _ => add(vec![n(v - a), n(a)]),
        }
    } else {
        match rng.int(0, 4) {
            0 => add(vec![n(a), n(v - a + if rng.chance(0.5) { 1 } else { -1 })]),
            1 => sub(n(a), n(v + a)), // subtraction the wrong way round
            2 => mul(vec![n(a), n(v - a)]),
            3 => sub(n(v + a), n(a + rng.int(1, 2))),
            _ => add(vec![n(a), n(v)]),
        }
    })
}

fn products(rng: &mut Rng, _l: u32, t: &Target, aim: bool) -> Option<Expr> {
    let v = t.value?.numer() as i64;
    let divisors: Vec<i64> = (2..v).filter(|d| v % d == 0).collect();
    let &d = rng.pick(&divisors);
    let e = v / d;
    Some(if aim {
        let inner: Vec<i64> = (2..e).filter(|k| e % k == 0).collect();
        match rng.int(0, 3) {
            0 if !inner.is_empty() => {
                let &k = rng.pick(&inner);
                let mut fs = vec![n(d), n(k), n(e / k)];
                rng.shuffle(&mut fs);
                mul(fs)
            }
            1 => {
                // the full prime factorisation, in some order
                let mut fs: Vec<Expr> = prime_factors(v).into_iter().map(n).collect();
                if fs.len() < 2 {
                    return None;
                }
                rng.shuffle(&mut fs);
                mul(fs)
            }
            _ => mul(vec![n(d), n(e)]),
        }
    } else {
        let s = if rng.chance(0.5) { 1 } else { -1 };
        let k = rng.int(1, 2) * s;
        match rng.int(0, 6) {
            0 => add(vec![n(d), n(e)]), // sum instead of product
            1 => pw(n(d), n(e)),        // dᵉ for d·e
            2 if e + k >= 2 => mul(vec![n(d), n(e + k)]),
            3 if d + k >= 2 => mul(vec![n(d + k), n(e)]),
            4 => mul(vec![n(d), n(d)]),
            5 => mul(vec![n(d), n(e), n(2)]),
            6 if d >= 3 => mul(vec![n(d - 1), n(e + 1)]),
            _ => return None,
        }
    })
}

fn fractions(rng: &mut Rng, _l: u32, t: &Target, aim: bool) -> Option<Expr> {
    let (p, q) = (t.parts[0], t.parts[1]);
    let k = rng.int(2, 6);
    Some(if aim {
        match rng.int(0, 2) {
            0 => frac(k * p, k * q),
            1 if 2 * p > 1 => {
                // p/q = r/(2q) + s/(2q) with r + s = 2p
                let r = rng.int(1, 2 * p - 1);
                add(vec![frac(r, 2 * q), frac(2 * p - r, 2 * q)])
            }
            _ => sub(frac(p + k, q), frac(k, q)),
        }
    } else {
        match rng.int(0, 4) {
            0 if 2 * p > 1 => {
                // r/(2q) + s/(2q) summed as (r + s)/(2q + 2q): denominators added too
                let r = rng.int(1, 2 * p - 1);
                mul(vec![
                    add(vec![n(r), n(2 * p - r)]),
                    pw(add(vec![n(2 * q), n(2 * q)]), n(-1)),
                ])
            }
            1 => frac(p + k, q + k), // the same number added to top and bottom
            2 => frac(k * p, q),     // scaled the top only
            3 => frac(q, p),         // flipped
            _ => frac(p, k * q),
        }
    })
}

/// `bⁱ`, written as plain `b` when `i = 1`.
fn pw_int(b: i64, i: i64) -> Expr {
    if i == 1 { n(b) } else { pw(n(b), n(i)) }
}

fn powers(rng: &mut Rng, _l: u32, t: &Target, aim: bool) -> Option<Expr> {
    let v = t.value?.numer() as i64;
    // Every way to write v as cᵏ, k ≥ 2: 64 = 2⁶ = 4³ = 8².
    let reps: Vec<(i64, i64)> = (2..=v)
        .flat_map(|c| (2..=10).map(move |k| (c, k)))
        .filter(|&(c, k)| c.checked_pow(k as u32) == Some(v))
        .collect();
    let &(b, e) = rng.pick(&reps);
    let i = rng.int(1, e - 1);
    let s = if rng.chance(0.5) { 1 } else { -1 };
    Some(if aim {
        match rng.int(0, 5) {
            0 | 1 => pw(n(b), n(e)),
            2 => mul(vec![pw_int(b, i), pw_int(b, e - i)]),
            3 => {
                let ks: Vec<i64> = (2..e).filter(|k| e % k == 0).collect();
                if ks.is_empty() {
                    return None;
                }
                let &k = rng.pick(&ks);
                pw(pw(n(b), n(k)), n(e / k))
            }
            4 => {
                let k = rng.int(1, 3);
                mul(vec![pw(n(b), n(e + k)), pw(pw_int(b, k), n(-1))])
            }
            5 if e >= 3 => {
                let j = rng.int(1, e - i - 1).max(1);
                if i + j >= e {
                    return None;
                }
                mul(vec![pw_int(b, i), pw_int(b, j), pw_int(b, e - i - j)])
            }
            _ => mul(vec![pw_int(b, i), n(b.pow((e - i) as u32))]),
        }
    } else {
        match rng.int(0, 10) {
            0 => mul(vec![n(b), n(e)]), // b·e for bᵉ
            1 => pw(n(e), n(b)),        // swapped
            2 => pw(n(b), n(e + s)),
            3 => pw(n(b + s.max(0) + (b == 2) as i64), n(e)), // neighbouring base
            4 if e >= 4 => {
                // added exponents that should multiply: (bⁱ)ʲ with i + j = e
                let i = rng.int(2, e - 2);
                if i * (e - i) == e {
                    return None;
                }
                pw(pw(n(b), n(i)), n(e - i))
            }
            5 => add(vec![pw_int(b, i), pw_int(b, e - i)]), // added instead of multiplied
            6 if e - i + s >= 1 => mul(vec![pw_int(b, i), pw_int(b, e - i + s)]),
            7 => mul(vec![pw(n(b), n(e)), pw(n(b), n(-1))]), // bᵉ/b
            8 => mul(vec![n(e), pw_int(b, e - 1)]),          // e·bᵉ⁻¹, a derivative habit
            9 => pw_int(b * b, e - 1),
            10 => add(vec![pw(n(b), n(e)), n(b)]),
            _ => mul(vec![n(v / b), n(b + 1)]),
        }
    })
}

fn prime_factors(mut v: i64) -> Vec<i64> {
    let mut out = Vec::new();
    let mut p = 2;
    while p * p <= v {
        while v % p == 0 {
            out.push(p);
            v /= p;
        }
        p += 1;
    }
    if v > 1 {
        out.push(v);
    }
    out
}

fn antiderivative_template(rng: &mut Rng, level: u32) -> Expr {
    let k = rng.int(2, 3 + level as i64);
    let c = rng.int(2, 5);
    let pool = match level {
        1 => 2,
        2 => 4,
        3 => 6,
        _ => 8,
    };
    match rng.int(0, pool - 1) {
        0 => pw(x(), n(k)),
        1 => mul(vec![n(c), pw(x(), n(k))]),
        2 => Expr::func(Func::Sin, x()),
        3 => add(vec![pw(x(), n(2)), mul(vec![n(c), x()])]),
        4 => Expr::func(Func::Sin, mul(vec![n(k), x()])),
        5 => pw(Expr::Const(crate::expr::Constant::E), mul(vec![n(k), x()])),
        6 => mul(vec![x(), Expr::func(Func::Ln, x())]),
        _ => Expr::func(Func::Cos, pw(x(), n(2))),
    }
}

fn derivatives(rng: &mut Rng, _l: u32, t: &Target, aim: bool) -> Option<Expr> {
    let f = t.antiderivative.clone()?;
    let c = rng.int(1, 9);
    Some(if aim {
        match rng.int(0, 3) {
            0 => f,
            1 => add(vec![f, n(c)]),
            2 => sub(f, n(c)),
            _ => add(vec![n(c), f]),
        }
    } else {
        match rng.int(0, 4) {
            0 => t.expr.clone(), // the derivative itself
            1 => mul(vec![n(c + 1), f]),
            2 => Expr::negated(f),
            3 => derivative(&t.expr, "x"), // went one step too far
            _ => simplify(&add(vec![mul(vec![x(), t.expr.clone()]), n(c)])),
        }
    })
}

// ---------- protocol ----------

fn formatted(e: &Expr) -> Json {
    Json::obj()
        .set("text", to_text(e))
        .set("latex", to_latex(e))
        .set("mathml", to_mathml(e))
        .build()
}

pub(crate) fn round_json(req: &Json) -> Result<Json> {
    let seed = req.get("seed").and_then(Json::as_f64).unwrap_or(1.0);
    if !(seed.is_finite() && seed >= 0.0 && seed.fract() == 0.0 && seed <= 9_007_199_254_740_991.0)
    {
        return Err(Error::invalid(
            "\"seed\" must be a whole number from 0 to 2^53 − 1",
        ));
    }
    let tier = req.get("tier").and_then(Json::as_str).unwrap_or("sums");
    let level = req
        .get("level")
        .and_then(Json::as_f64)
        .unwrap_or(1.0)
        .clamp(1.0, 5.0) as u32;
    let count = req
        .get("count")
        .and_then(Json::as_f64)
        .unwrap_or(16.0)
        .clamp(6.0, 36.0) as usize;
    let r = round(seed as u64, tier, level, count)?;
    let tiles = r
        .tiles
        .iter()
        .map(|t| {
            Json::obj()
                .set("expr", formatted(&t.expr))
                .set("correct", t.correct)
                .set("reveal", formatted(&t.reveal))
                .build()
        })
        .collect();
    Ok(Json::obj()
        .set("tier", r.tier)
        .set("level", r.level as usize)
        .set("seed", seed)
        .set("rule", r.rule)
        .set("target", formatted(&r.target))
        .set("correctCount", r.tiles.iter().filter(|t| t.correct).count())
        .set("tiles", Json::Arr(tiles))
        .set("evidence", "exact")
        .build())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_tile_is_judged_by_the_engine() {
        for tier in TIERS {
            for level in 1..=5 {
                for seed in 0..12 {
                    let r = round(seed, tier, level, 16).unwrap();
                    assert_eq!(r.tiles.len(), 16, "{tier} L{level} seed {seed} filled");
                    let good = r.tiles.iter().filter(|t| t.correct).count();
                    assert!(
                        (3..=10).contains(&good),
                        "{tier} L{level} seed {seed}: {good} correct"
                    );
                    for t in &r.tiles {
                        // Re-check independently of the generator.
                        let ok = if r.rule == "derivative" {
                            equivalent(&derivative(&t.expr, "x"), &r.target).unwrap()
                                == Verdict::Identical
                        } else {
                            simplify(&t.expr).as_rat() == simplify(&r.target).as_rat()
                        };
                        assert_eq!(
                            ok,
                            t.correct,
                            "{tier}: {} vs {}",
                            to_text(&t.expr),
                            to_text(&r.target)
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn rounds_are_reproducible() {
        let a = round(42, "powers", 3, 16).unwrap();
        let b = round(42, "powers", 3, 16).unwrap();
        let texts = |r: &Round| r.tiles.iter().map(|t| to_text(&t.expr)).collect::<Vec<_>>();
        assert_eq!(texts(&a), texts(&b));
        assert_ne!(texts(&a), texts(&round(43, "powers", 3, 16).unwrap()));
    }
}
