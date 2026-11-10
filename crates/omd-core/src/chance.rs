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

/// `trials` means of `n` draws each.
pub fn sample_means(d: Dist, n: u32, trials: u32, seed: u64) -> Vec<f64> {
    let mut rng = Rng::new(seed);
    (0..trials)
        .map(|_| (0..n).map(|_| d.draw(&mut rng)).sum::<f64>() / n as f64)
        .collect()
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
        let m = sample_means(Dist::Dice, 30, 4000, 1);
        let mean = m.iter().sum::<f64>() / m.len() as f64;
        assert!((mean - 3.5).abs() < 0.05);
        let w = walk(2, 100, 3, 9);
        assert_eq!(w.len(), 3);
        assert_eq!(w[0].len(), 202);
    }
}
