//! Seeded experiments (sampled): a Galton board, random walks and the central limit
//! theorem. The same seed always gives the same run, and each result carries the exact
//! expectation it should approach.

use crate::random::Rng;

pub struct Galton {
    /// Bit k of a path is 1 when the ball went right at row k.
    pub paths: Vec<u64>,
    pub bins: Vec<u32>,
    /// balls · C(rows, k) pᵏ (1 − p)^(rows − k)
    pub expected: Vec<f64>,
}

pub fn galton(rows: u32, balls: u32, p: f64, seed: u64) -> Galton {
    let mut rng = Rng::new(seed);
    let mut bins = vec![0u32; rows as usize + 1];
    let mut paths = Vec::with_capacity(balls as usize);
    for _ in 0..balls {
        let mut path = 0u64;
        for k in 0..rows {
            if rng.chance(p) {
                path |= 1 << k;
            }
        }
        bins[path.count_ones() as usize] += 1;
        paths.push(path);
    }
    let mut expected = Vec::with_capacity(rows as usize + 1);
    let mut c = 1.0f64;
    for k in 0..=rows {
        expected.push(balls as f64 * c * p.powi(k as i32) * (1.0 - p).powi((rows - k) as i32));
        c = c * (rows - k) as f64 / (k + 1) as f64;
    }
    Galton {
        paths,
        bins,
        expected,
    }
}

/// Positions after each ±1 step (1D) or unit step in a random lattice direction (2D).
pub fn walk(dims: u32, steps: u32, walkers: u32, seed: u64) -> Vec<Vec<i32>> {
    let mut rng = Rng::new(seed);
    (0..walkers)
        .map(|_| {
            let mut out = Vec::with_capacity((steps as usize + 1) * dims as usize);
            let (mut x, mut y) = (0i32, 0i32);
            out.push(0);
            if dims == 2 {
                out.push(0);
            }
            for _ in 0..steps {
                if dims == 2 {
                    match rng.int(0, 3) {
                        0 => x += 1,
                        1 => x -= 1,
                        2 => y += 1,
                        _ => y -= 1,
                    }
                    out.push(x);
                    out.push(y);
                } else {
                    x += if rng.chance(0.5) { 1 } else { -1 };
                    out.push(x);
                }
            }
            out
        })
        .collect()
}

#[derive(Clone, Copy, Debug)]
pub enum Dist {
    Uniform,
    Exponential,
    Dice,
    Coin,
}

impl Dist {
    pub fn from_name(s: &str) -> Option<Dist> {
        match s {
            "uniform" => Some(Dist::Uniform),
            "exponential" => Some(Dist::Exponential),
            "dice" => Some(Dist::Dice),
            "coin" => Some(Dist::Coin),
            _ => None,
        }
    }
    /// Exact mean and variance of one draw.
    pub fn moments(self) -> (f64, f64) {
        match self {
            Dist::Uniform => (0.5, 1.0 / 12.0),
            Dist::Exponential => (1.0, 1.0),
            Dist::Dice => (3.5, 35.0 / 12.0),
            Dist::Coin => (0.5, 0.25),
        }
    }
    /// The first and last value of a discrete distribution, whose values are one apart.
    pub fn least(self) -> Option<(f64, f64)> {
        match self {
            Dist::Dice => Some((1.0, 6.0)),
            Dist::Coin => Some((0.0, 1.0)),
            _ => None,
        }
    }
    /// The stretch of the number line one draw is shown on. Exponential is cut at 6.
    pub fn axis(self) -> (f64, f64) {
        match self {
            Dist::Uniform => (0.0, 1.0),
            Dist::Exponential => (0.0, 6.0),
            Dist::Dice => (0.5, 6.5),
            Dist::Coin => (-0.5, 1.5),
        }
    }
    /// The law of one draw: probabilities on discrete values, density samples otherwise.
    pub fn parent(self) -> Vec<(f64, f64)> {
        match self {
            Dist::Uniform => vec![(0.0, 1.0), (1.0, 1.0)],
            Dist::Exponential => (0..=60)
                .map(|i| {
                    let x = i as f64 / 10.0;
                    (x, (-x).exp())
                })
                .collect(),
            Dist::Dice => (1..=6).map(|v| (v as f64, 1.0 / 6.0)).collect(),
            Dist::Coin => vec![(0.0, 0.5), (1.0, 0.5)],
        }
    }
    fn draw(self, rng: &mut Rng) -> f64 {
        match self {
            Dist::Uniform => rng.unit(),
            Dist::Exponential => -(1.0 - rng.unit()).ln(),
            Dist::Dice => rng.int(1, 6) as f64,
            Dist::Coin => {
                if rng.chance(0.5) {
                    1.0
                } else {
                    0.0
                }
            }
        }
    }
}

pub struct Sampled {
    pub means: Vec<f64>,
    /// The individual draws of the first `keep` trials, `n` per trial.
    pub draws: Vec<f64>,
}

/// `trials` means of `n` draws each.
pub fn sample_means(d: Dist, n: u32, trials: u32, seed: u64, keep: u32) -> Sampled {
    let mut rng = Rng::new(seed);
    let mut draws = Vec::with_capacity((n * keep.min(trials)) as usize);
    let means = (0..trials)
        .map(|t| {
            let mut sum = 0.0;
            for _ in 0..n {
                let v = d.draw(&mut rng);
                if t < keep {
                    draws.push(v);
                }
                sum += v;
            }
            sum / n as f64
        })
        .collect();
    Sampled { means, draws }
}

/// Root-mean-square distance from the start after each step, over all walkers.
pub fn rms(walks: &[Vec<i32>], dims: u32) -> Vec<f64> {
    let dims = dims as usize;
    let steps = walks.first().map_or(0, |w| w.len() / dims);
    (0..steps)
        .map(|i| {
            let sum: f64 = walks
                .iter()
                .map(|w| {
                    w[i * dims..(i + 1) * dims]
                        .iter()
                        .map(|&v| (v as f64).powi(2))
                        .sum::<f64>()
                })
                .sum();
            (sum / walks.len() as f64).sqrt()
        })
        .collect()
}

pub struct Histogram {
    pub counts: Vec<u32>,
    pub lo: f64,
    pub hi: f64,
    /// Means that fell outside `lo..hi`. Densities still divide by every trial.
    pub outside: u32,
    /// The normal limit's probability for each bin (density at the centre times the width).
    pub normal: Vec<f64>,
}

/// Bins the means over mean ± 4.2 sd of the limit, cut to the distribution's axis.
/// Discrete distributions bin on their lattice, so every bar is centred on values the mean
/// can take and no bar is empty only because bins and lattice disagree.
pub fn histogram(d: Dist, n: u32, means: &[f64], max_bins: usize) -> Histogram {
    let (mu, var) = d.moments();
    let sd = (var / n as f64).sqrt();
    let (a, b) = d.axis();
    let lo = (mu - 4.2 * sd).max(a);
    let hi = (mu + 4.2 * sd).min(b);
    let (lo, hi, bins, index): (f64, f64, usize, Box<dyn Fn(f64) -> i64>) = match d.least() {
        Some((first, last)) => {
            let h = 1.0 / n as f64;
            let at = |v: f64| (v - first) * n as f64;
            let top = at(last).round() as i64;
            let from = ((at(lo) - 1e-9).ceil() as i64).max(0);
            let to = ((at(hi) + 1e-9).floor() as i64).min(top);
            let group = ((to - from + 1) as usize).div_ceil(max_bins) as i64;
            let centre = at(mu).round() as i64 - (group - 1) / 2;
            let start = centre
                - group
                    * (centre - from)
                        .max(0)
                        .saturating_add(group - 1)
                        .div_euclid(group);
            let bars = (to - start + 1).max(1).div_euclid(group)
                + i64::from((to - start + 1).rem_euclid(group) != 0);
            (
                first + h * (start as f64 - 0.5),
                first + h * ((start + bars * group) as f64 - 0.5),
                bars as usize,
                Box::new(move |m: f64| {
                    (((m - first) * n as f64).round() as i64 - start).div_euclid(group)
                }) as Box<dyn Fn(f64) -> i64>,
            )
        }
        None => {
            let width = (hi - lo) / max_bins as f64;
            (
                lo,
                hi,
                max_bins,
                Box::new(move |m: f64| ((m - lo) / width).floor() as i64)
                    as Box<dyn Fn(f64) -> i64>,
            )
        }
    };
    let mut counts = vec![0u32; bins];
    let mut outside = 0;
    for &m in means {
        match usize::try_from(index(m)).ok().filter(|&k| k < bins) {
            Some(k) => counts[k] += 1,
            None => outside += 1,
        }
    }
    let width = (hi - lo) / bins as f64;
    let normal = (0..bins)
        .map(|k| {
            let z = (lo + (k as f64 + 0.5) * width - mu) / sd;
            (-0.5 * z * z).exp() / (sd * (2.0 * std::f64::consts::PI).sqrt()) * width
        })
        .collect();
    Histogram {
        counts,
        lo,
        hi,
        outside,
        normal,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn galton_is_reproducible_and_counts_add_up() {
        let a = galton(12, 2000, 0.5, 7);
        let b = galton(12, 2000, 0.5, 7);
        assert_eq!(a.paths, b.paths);
        assert_eq!(a.bins.iter().sum::<u32>(), 2000);
        assert!((a.expected.iter().sum::<f64>() - 2000.0).abs() < 1e-9);
        let m = sample_means(Dist::Dice, 30, 4000, 1, 2);
        let mean = m.means.iter().sum::<f64>() / m.means.len() as f64;
        assert!((mean - 3.5).abs() < 0.05);
        assert_eq!(m.draws.len(), 60);
        let w = walk(2, 100, 3, 9);
        assert_eq!(w.len(), 3);
        assert_eq!(w[0].len(), 202);
        let r = rms(&w, 2);
        assert_eq!(r.len(), 101);
        assert_eq!(r[0], 0.0);
        assert_eq!(r[1], 1.0);
    }

    fn binned(d: Dist, n: u32, bins: usize) -> Histogram {
        let m = sample_means(d, n, 6000, 3, 0).means;
        let h = histogram(d, n, &m, bins);
        assert_eq!(
            h.counts.iter().sum::<u32>() + h.outside,
            6000,
            "{d:?} n={n}"
        );
        assert!(h.counts.len() <= bins, "{d:?} n={n}: {}", h.counts.len());
        h
    }

    #[test]
    fn discrete_means_get_one_bar_per_value_centred_on_it() {
        let h = binned(Dist::Coin, 1, 42);
        assert_eq!((h.counts.len(), h.lo, h.hi), (2, -0.5, 1.5));
        let h = binned(Dist::Dice, 1, 42);
        assert_eq!((h.counts.len(), h.lo, h.hi), (6, 0.5, 6.5));
        let h = binned(Dist::Coin, 4, 42);
        assert_eq!(h.counts.len(), 5);
        assert!(h.counts.iter().all(|&c| c > 0));
        assert!((h.lo + 0.125).abs() < 1e-12 && (h.hi - 1.125).abs() < 1e-12);
    }

    #[test]
    fn large_n_groups_lattice_values_without_empty_comb_teeth() {
        for (d, n) in [(Dist::Dice, 100), (Dist::Coin, 100), (Dist::Dice, 60)] {
            let h = binned(d, n, 42);
            // Across the middle of the bell no bar may be empty.
            let mid = h.counts.len() / 2;
            assert!(
                h.counts[mid - 4..mid + 4].iter().all(|&c| c > 0),
                "{d:?} {n}"
            );
            assert!(h.outside < 12, "{d:?} {n}: {}", h.outside);
        }
    }

    #[test]
    fn normal_column_is_a_probability_and_matches_large_n() {
        for (d, n) in [
            (Dist::Exponential, 60),
            (Dist::Uniform, 30),
            (Dist::Dice, 30),
        ] {
            let h = binned(d, n, 42);
            let total: f64 = h.normal.iter().sum();
            assert!((total - 1.0).abs() < 0.01, "{d:?}: {total}");
            let off: f64 = h
                .counts
                .iter()
                .zip(&h.normal)
                .map(|(&c, &p)| (c as f64 / 6000.0 - p).abs())
                .sum();
            assert!(off < 0.14, "{d:?}: {off}");
        }
    }
}
