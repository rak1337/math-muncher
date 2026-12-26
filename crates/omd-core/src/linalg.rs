//! Small square matrices (2×2 and 3×3). Determinant, trace, rank, inverse and the
//! characteristic polynomial are exact when every entry is a rational that fits in `i128`;
//! eigenvalues are roots of that polynomial in floating point (numerical).

use crate::rational::Q;

pub type M = Vec<Vec<f64>>;

pub struct Exact {
    pub det: Q,
    pub trace: Q,
    pub rank: usize,
    pub inverse: Option<Vec<Vec<Q>>>,
    /// Coefficients of det(λI − A), highest power first, leading 1.
    pub charpoly: Vec<Q>,
}

/// Gauss–Jordan over Q: (rank, determinant, inverse). `None` on overflow.
pub fn exact(a: &[Vec<Q>]) -> Option<Exact> {
    let n = a.len();
    let mut m: Vec<Vec<Q>> = a
        .iter()
        .enumerate()
        .map(|(i, r)| {
            let mut row = r.clone();
            row.extend((0..n).map(|j| if i == j { Q::ONE } else { Q::ZERO }));
            row
        })
        .collect();
    let mut det = Q::ONE;
    let mut rank = 0;
    let mut row = 0;
    for col in 0..n {
        let Some(p) = (row..n).find(|&r| !m[r][col].is_zero()) else {
            det = Q::ZERO;
            continue;
        };
        if p != row {
            m.swap(p, row);
            det = det.neg();
        }
        let piv = m[row][col];
        det = det.mul(piv)?;
        let inv = piv.recip()?;
        for x in m[row].iter_mut() {
            *x = x.mul(inv)?;
        }
        for r in 0..n {
            if r != row && !m[r][col].is_zero() {
                let f = m[r][col];
                let pivot = m[row].clone();
                for (x, p) in m[r].iter_mut().zip(&pivot) {
                    *x = x.sub(p.mul(f)?)?;
                }
            }
        }
        row += 1;
        rank += 1;
    }
    let trace = (0..n).try_fold(Q::ZERO, |s, i| s.add(a[i][i]))?;
    let charpoly = match n {
        2 => vec![Q::ONE, trace.neg(), det],
        3 => {
            let minor = |i: usize, j: usize| -> Option<Q> {
                a[i][i].mul(a[j][j])?.sub(a[i][j].mul(a[j][i])?)
            };
            let c1 = minor(0, 1)?.add(minor(0, 2)?)?.add(minor(1, 2)?)?;
            vec![Q::ONE, trace.neg(), c1, det.neg()]
        }
        _ => return None,
    };
    let inverse = (rank == n).then(|| m.iter().map(|r| r[n..].to_vec()).collect());
    Some(Exact {
        det: if rank < n { Q::ZERO } else { det },
        trace,
        rank,
        inverse,
        charpoly,
    })
}

/// Roots of a monic quadratic or cubic, as (re, im) pairs.
pub fn roots(coeffs: &[f64]) -> Vec<(f64, f64)> {
    match coeffs.len() {
        3 => {
            let (b, c) = (coeffs[1], coeffs[2]);
            let d = b * b - 4.0 * c;
            if d >= 0.0 {
                let s = d.sqrt();
                // Numerically stable pair.
                let q = -0.5 * (b + s.copysign(b));
                let r1 = if q != 0.0 { c / q } else { 0.0 };
                let mut v = [q, r1];
                if q == 0.0 {
                    v = [0.0, -b];
                }
                v.sort_by(|x, y| y.total_cmp(x));
                vec![(v[0], 0.0), (v[1], 0.0)]
            } else {
                let s = (-d).sqrt() / 2.0;
                vec![(-b / 2.0, s), (-b / 2.0, -s)]
            }
        }
        4 => {
            // Scale by a power of two so that no coefficient exceeds 1.
            let size = coeffs[1]
                .abs()
                .max(coeffs[2].abs().sqrt())
                .max(coeffs[3].abs().cbrt());
            if size == 0.0 {
                return vec![(0.0, 0.0); 3];
            }
            let unit = 2f64.powi(size.log2().ceil() as i32);
            let (a, b, c) = (
                coeffs[1] / unit,
                coeffs[2] / unit / unit,
                coeffs[3] / unit / unit / unit,
            );
            let mut out = unit_cubic(a, b, c);
            for r in &mut out {
                *r = (r.0 * unit, r.1 * unit);
            }
            out.sort_by(|x, y| y.0.total_cmp(&x.0).then(y.1.total_cmp(&x.1)));
            out
        }
        _ => Vec::new(),
    }
}

/// Roots of x³ + ax² + bx + c with coefficients of size at most 1. One real root is found
/// first and divided out, so that roots of very different sizes keep their digits.
fn unit_cubic(a: f64, b: f64, c: f64) -> Vec<(f64, f64)> {
    const EPS: f64 = 16.0 * f64::EPSILON;
    // x = t − a/3: t³ + pt + q = 0.
    let p = b - a * a / 3.0;
    let q = 2.0 * a * a * a / 27.0 - a * b / 3.0 + c;
    let shift = -a / 3.0;
    // The discriminant (positive for a complex pair) from p and q loses its digits when the
    // roots differ in size, and from a, b and c when they are close. Keep the surer one.
    let ep = EPS * (b.abs() + a * a / 3.0);
    let eq = EPS * (2.0 * a.abs().powi(3) / 27.0 + (a * b).abs() / 3.0 + c.abs());
    let near = (q / 2.0).powi(2) + (p / 3.0).powi(3);
    let near_error = (q.abs() + eq) * eq / 2.0
        + (p.abs() + ep).powi(2) * ep / 9.0
        + EPS * ((q / 2.0).powi(2) + (p / 3.0).abs().powi(3));
    let terms = [
        4.0 * a * a * a * c,
        -a * a * b * b,
        -18.0 * a * b * c,
        4.0 * b * b * b,
        27.0 * c * c,
    ];
    let far = terms.iter().sum::<f64>() / 108.0;
    let far_error = EPS * terms.iter().map(|x| x.abs()).sum::<f64>() / 108.0;
    let (disc, error) = if near_error < far_error {
        (near, near_error)
    } else {
        (far, far_error)
    };
    let polish = |mut x: f64| {
        let mut last = f64::INFINITY;
        for _ in 0..32 {
            let step = (((x + a) * x + b) * x + c) / ((3.0 * x + 2.0 * a) * x + b);
            if !step.is_finite() || step.abs() >= last {
                break;
            }
            x -= step;
            last = step.abs();
        }
        // Without a constant term this root, if it is not a large one, is exactly 0.
        if c == 0.0 && x.abs() < EPS { 0.0 } else { x }
    };
    if disc.abs() <= error {
        if p.abs() <= ep {
            return vec![(shift, 0.0); 3];
        }
        let double = (9.0 * c - a * b) / (2.0 * (a * a - 3.0 * b));
        return vec![
            (polish(-a - 2.0 * double), 0.0),
            (double, 0.0),
            (double, 0.0),
        ];
    }
    let real = if disc < 0.0 {
        // Three real roots: take the one of largest size.
        let r = (-p / 3.0).sqrt();
        let phi = (-q / (2.0 * r * r * r)).clamp(-1.0, 1.0).acos();
        (0..3)
            .map(|k| 2.0 * r * ((phi + 2.0 * std::f64::consts::PI * k as f64) / 3.0).cos() + shift)
            .max_by(|x, y| x.abs().total_cmp(&y.abs()))
            .unwrap()
    } else {
        let u = (-q / 2.0 - disc.sqrt().copysign(q)).cbrt();
        u - p / (3.0 * u) + shift
    };
    let x = polish(real);
    // Divide from whichever end is stable for a root of this size.
    let rest = if x.abs().powi(3) > c.abs() {
        let k = -c / x;
        [1.0, (k - b) / x, k]
    } else {
        [1.0, a + x, b + (a + x) * x]
    };
    let mut pair = roots(&rest);
    if (pair[0].1 == 0.0) != (disc < 0.0) {
        pair = vec![(-rest[1] / 2.0, 0.0); 2];
    }
    vec![(x, 0.0), pair[0], pair[1]]
}

fn normalise(v: Vec<f64>) -> Option<Vec<f64>> {
    let n = v.iter().map(|x| x * x).sum::<f64>().sqrt();
    (n > 1e-9).then(|| v.into_iter().map(|x| x / n).collect())
}

/// A basis of the null space of `a − λI` for a real eigenvalue λ.
pub fn eigenvectors(a: &M, lambda: f64) -> Vec<Vec<f64>> {
    let n = a.len();
    const TOL: f64 = 1e-7;
    // Scaling a row leaves the null space alone, so each row is judged against its own size
    // and the ones that are not zero become unit vectors.
    let rows: M = (0..n)
        .filter_map(|i| {
            let size = a[i].iter().fold(lambda.abs(), |m, x| m.max(x.abs()));
            let r: Vec<f64> = (0..n)
                .map(|j| (a[i][j] - if i == j { lambda } else { 0.0 }) / size)
                .collect();
            (r.iter().any(|x| x.abs() > TOL)).then(|| normalise(r))?
        })
        .collect();
    let unit = |k: usize| (0..n).map(|j| if j == k { 1.0 } else { 0.0 }).collect();
    if rows.is_empty() {
        return (0..n).map(unit).collect();
    }
    if n == 2 {
        let r = &rows[0];
        return normalise(vec![-r[1], r[0]]).into_iter().collect();
    }
    let cross = |u: &Vec<f64>, v: &Vec<f64>| {
        vec![
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
        ]
    };
    let mut best: Option<Vec<f64>> = None;
    let mut best_n = 0.0;
    for i in 0..rows.len() {
        for j in i + 1..rows.len() {
            let c = cross(&rows[i], &rows[j]);
            let m = c.iter().map(|x| x * x).sum::<f64>();
            if m > best_n {
                best_n = m;
                best = Some(c);
            }
        }
    }
    if best_n.sqrt() > TOL {
        return normalise(best.unwrap()).into_iter().collect();
    }
    // Rank one: the plane orthogonal to the one independent row.
    let r = &rows[0];
    let seed = if r[0].abs() < 0.9 * r.iter().fold(0.0f64, |m, x| m.max(x.abs())) {
        vec![1.0, 0.0, 0.0]
    } else {
        vec![0.0, 1.0, 0.0]
    };
    let u = normalise(cross(r, &seed)).unwrap_or(vec![0.0, 0.0, 1.0]);
    let w = normalise(cross(r, &u)).unwrap_or(vec![0.0, 0.0, 1.0]);
    vec![u, w]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn q(v: &[&[i128]]) -> Vec<Vec<Q>> {
        v.iter()
            .map(|r| r.iter().map(|&x| Q::int(x)).collect())
            .collect()
    }

    #[test]
    fn exact_determinant_inverse_and_eigenvalues() {
        let a = q(&[&[2, 1], &[1, 2]]);
        let e = exact(&a).unwrap();
        assert_eq!(e.det, Q::int(3));
        assert_eq!(e.inverse.unwrap()[0][0], Q::new(2, 3).unwrap());
        let r = roots(&[1.0, -4.0, 3.0]);
        assert_eq!(r, vec![(3.0, 0.0), (1.0, 0.0)]);
        let s = exact(&q(&[&[1, 2, 3], &[2, 4, 6], &[1, 0, 1]])).unwrap();
        assert_eq!((s.rank, s.det), (2, Q::ZERO));
        // Rotation by 90°: eigenvalues ±i.
        let r = roots(&[1.0, 0.0, 1.0]);
        assert_eq!(r, vec![(0.0, 1.0), (0.0, -1.0)]);
        // diag(1, 2, 3) has charpoly λ³ − 6λ² + 11λ − 6.
        let d = exact(&q(&[&[1, 0, 0], &[0, 2, 0], &[0, 0, 3]])).unwrap();
        let c: Vec<f64> = d.charpoly.iter().map(|x| x.to_f64()).collect();
        assert_eq!(c, vec![1.0, -6.0, 11.0, -6.0]);
        let r = roots(&c);
        for (got, want) in r.iter().zip([3.0, 2.0, 1.0]) {
            assert!((got.0 - want).abs() < 1e-9 && got.1 == 0.0);
        }
        let m: M = vec![
            vec![1.0, 0.0, 0.0],
            vec![0.0, 2.0, 0.0],
            vec![0.0, 0.0, 3.0],
        ];
        let v = eigenvectors(&m, 2.0);
        assert_eq!(v.len(), 1);
        assert!((v[0][1].abs() - 1.0).abs() < 1e-12);
        assert_eq!(
            eigenvectors(&vec![vec![1.0, 0.0], vec![0.0, 1.0]], 1.0).len(),
            2
        );
    }

    /// The roots of (x − r)(x − s)(x − t), largest first.
    fn from_roots(r: f64, s: f64, t: f64) -> Vec<f64> {
        roots(&[1.0, -(r + s + t), r * s + r * t + s * t, -r * s * t])
            .into_iter()
            .map(|(re, im)| {
                assert_eq!(im, 0.0, "{r}, {s}, {t}");
                re
            })
            .collect()
    }

    #[test]
    fn cubic_roots_of_very_different_sizes_stay_apart() {
        for want in [
            [1e8, 2.0, 1.0],
            [1e8, 1e8, 1.0],
            [1e8, 1.0, 1.0],
            [1e10, 1e5, 1.0],
            [3.0, -2.0, -1e8],
            [3e-3, 2e-3, 1e-3],
            [3e-9, 2e-9, 1e-9],
            [1.002, 1.001, 1.0],
            [7.0, 7.0, 7.0],
            [5.0, 0.0, 0.0],
        ] {
            for (got, w) in from_roots(want[0], want[1], want[2]).iter().zip(want) {
                assert!((got - w).abs() <= 1e-7 * w.abs(), "{want:?}: {got}");
            }
        }
        // (x − 1)(x² − 2·10⁸x + 2·10¹⁶): a small real root beside a large complex pair.
        let r = roots(&[1.0, -200000001.0, 2.00000002e16, -2e16]);
        assert!(r.contains(&(1.0, 0.0)), "{r:?}");
        assert!(r.iter().any(|z| (z.1 - 1e8).abs() < 1.0), "{r:?}");
    }

    #[test]
    fn eigenvectors_of_rows_of_very_different_sizes() {
        let diag = |a: f64, b: f64, c: f64| -> M {
            vec![vec![a, 0.0, 0.0], vec![0.0, b, 0.0], vec![0.0, 0.0, c]]
        };
        let v = eigenvectors(&diag(1e8, 1.0, 2.0), 1.0);
        assert_eq!((v.len(), v[0][1].abs()), (1, 1.0));
        assert_eq!(eigenvectors(&diag(3e-9, 1e-9, 2e-9), 1e-9).len(), 1);
        assert_eq!(eigenvectors(&diag(1e8, 1.0, 1.0), 1.0).len(), 2);
    }
}
