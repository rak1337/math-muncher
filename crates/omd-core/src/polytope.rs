//! Regular polytopes in 2–8 dimensions: the hypercube, the simplex and the cross-polytope.
//! Counts of faces are exact (closed forms, checked against the generated vertices and
//! edges); coordinates after rotation are numerical. Slicing cuts the rotated polytope by
//! the hyperplane `x_last = offset` and returns the segments where it meets the 2-faces.

use crate::error::{Error, Result};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Family {
    Cube,
    Simplex,
    Cross,
}

impl Family {
    pub fn from_name(s: &str) -> Option<Family> {
        match s {
            "cube" | "hypercube" => Some(Family::Cube),
            "simplex" => Some(Family::Simplex),
            "cross" | "orthoplex" => Some(Family::Cross),
            _ => None,
        }
    }
}

pub struct Polytope {
    pub dim: usize,
    pub vertices: Vec<Vec<f64>>,
    pub edges: Vec<(usize, usize)>,
    /// Each 2-face as a cycle of vertex indices.
    pub faces: Vec<Vec<usize>>,
}

pub const MAX_DIM: usize = 8;

fn binom(n: u64, k: u64) -> u64 {
    if k > n {
        return 0;
    }
    (0..k).fold(1u64, |acc, i| acc * (n - i) / (i + 1))
}

/// `f[k]` = number of k-dimensional faces, for k = 0..dim−1.
pub fn f_vector(family: Family, n: usize) -> Vec<u64> {
    let n = n as u64;
    (0..n)
        .map(|k| match family {
            Family::Cube => binom(n, k) << (n - k),
            Family::Simplex => binom(n + 1, k + 1),
            Family::Cross => binom(n, k + 1) << (k + 1),
        })
        .collect()
}

/// Euler characteristic of the boundary: Σ (−1)ᵏ fₖ, which is 1 − (−1)ⁿ.
pub fn euler(f: &[u64]) -> i64 {
    f.iter()
        .enumerate()
        .map(|(k, &v)| if k % 2 == 0 { v as i64 } else { -(v as i64) })
        .sum()
}

pub fn build(family: Family, n: usize) -> Result<Polytope> {
    if !(2..=MAX_DIM).contains(&n) {
        return Err(Error::invalid(format!(
            "Dimension must be between 2 and {MAX_DIM}"
        )));
    }
    let mut p = match family {
        Family::Cube => {
            let vertices = (0..1usize << n)
                .map(|m| {
                    (0..n)
                        .map(|b| if m >> b & 1 == 1 { 1.0 } else { -1.0 })
                        .collect()
                })
                .collect();
            let mut edges = Vec::new();
            for m in 0..1usize << n {
                for b in 0..n {
                    if m >> b & 1 == 0 {
                        edges.push((m, m | 1 << b));
                    }
                }
            }
            let mut faces = Vec::new();
            for m in 0..1usize << n {
                for a in 0..n {
                    for b in a + 1..n {
                        if m >> a & 1 == 0 && m >> b & 1 == 0 {
                            faces.push(vec![m, m | 1 << a, m | 1 << a | 1 << b, m | 1 << b]);
                        }
                    }
                }
            }
            Polytope {
                dim: n,
                vertices,
                edges,
                faces,
            }
        }
        Family::Simplex => {
            // e₁ … eₙ and a(1, …, 1) with a = (1 − √(n+1))/n are pairwise √2 apart.
            let a = (1.0 - ((n + 1) as f64).sqrt()) / n as f64;
            let mut vertices: Vec<Vec<f64>> = (0..n)
                .map(|i| (0..n).map(|j| if i == j { 1.0 } else { 0.0 }).collect())
                .collect();
            vertices.push(vec![a; n]);
            let mut centre = vec![0.0; n];
            for v in &vertices {
                for (c, x) in centre.iter_mut().zip(v) {
                    *c += x / (n + 1) as f64;
                }
            }
            for v in &mut vertices {
                for (x, c) in v.iter_mut().zip(&centre) {
                    *x -= c;
                }
            }
            let m = n + 1;
            let mut edges = Vec::new();
            let mut faces = Vec::new();
            for i in 0..m {
                for j in i + 1..m {
                    edges.push((i, j));
                    for k in j + 1..m {
                        faces.push(vec![i, j, k]);
                    }
                }
            }
            Polytope {
                dim: n,
                vertices,
                edges,
                faces,
            }
        }
        Family::Cross => {
            // Vertex 2i is +eᵢ, 2i+1 is −eᵢ; antipodes never share a face.
            let vertices = (0..2 * n)
                .map(|v| {
                    (0..n)
                        .map(|j| {
                            if j == v / 2 {
                                if v % 2 == 0 { 1.0 } else { -1.0 }
                            } else {
                                0.0
                            }
                        })
                        .collect()
                })
                .collect();
            let mut edges = Vec::new();
            let mut faces = Vec::new();
            for i in 0..2 * n {
                for j in i + 1..2 * n {
                    if i / 2 == j / 2 {
                        continue;
                    }
                    edges.push((i, j));
                    for k in j + 1..2 * n {
                        if k / 2 != i / 2 && k / 2 != j / 2 {
                            faces.push(vec![i, j, k]);
                        }
                    }
                }
            }
            Polytope {
                dim: n,
                vertices,
                edges,
                faces,
            }
        }
    };
    // Circumradius 1.
    let r = p.vertices[0].iter().map(|x| x * x).sum::<f64>().sqrt();
    for v in &mut p.vertices {
        for x in v.iter_mut() {
            *x /= r;
        }
    }
    Ok(p)
}

/// Applies plane rotations `(i, j, angle)` in order.
pub fn rotate(p: &mut Polytope, rotations: &[(usize, usize, f64)]) {
    for &(i, j, t) in rotations {
        if i >= p.dim || j >= p.dim || i == j {
            continue;
        }
        let (c, s) = (t.cos(), t.sin());
        for v in &mut p.vertices {
            let (a, b) = (v[i], v[j]);
            v[i] = c * a - s * b;
            v[j] = s * a + c * b;
        }
    }
}

/// Segments where the hyperplane `x[dim−1] = offset` crosses the 2-faces.
pub fn slice(p: &Polytope, offset: f64) -> Vec<(Vec<f64>, Vec<f64>)> {
    let last = p.dim - 1;
    // A vertex exactly on the plane counts as above it, a consistent perturbation.
    let side = |v: usize| p.vertices[v][last] - offset >= 0.0;
    let cross = |a: usize, b: usize| {
        let (va, vb) = (&p.vertices[a], &p.vertices[b]);
        let t = (offset - va[last]) / (vb[last] - va[last]);
        va.iter()
            .zip(vb)
            .map(|(x, y)| x + t * (y - x))
            .collect::<Vec<f64>>()
    };
    let mut out = Vec::new();
    for f in &p.faces {
        let mut hits = Vec::new();
        for k in 0..f.len() {
            let (a, b) = (f[k], f[(k + 1) % f.len()]);
            if side(a) != side(b) {
                hits.push(cross(a, b));
            }
        }
        if hits.len() == 2 {
            let b = hits.pop().unwrap();
            let a = hits.pop().unwrap();
            out.push((a, b));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_match_the_closed_forms_and_euler() {
        for fam in [Family::Cube, Family::Simplex, Family::Cross] {
            for n in 2..=MAX_DIM {
                let p = build(fam, n).unwrap();
                let f = f_vector(fam, n);
                assert_eq!(p.vertices.len() as u64, f[0], "{fam:?} {n}");
                assert_eq!(p.edges.len() as u64, f[1], "{fam:?} {n}");
                if n >= 3 {
                    assert_eq!(p.faces.len() as u64, f[2], "{fam:?} {n}");
                }
                let expected = if n % 2 == 0 { 0 } else { 2 };
                assert_eq!(euler(&f), expected);
                // Regular: every edge has the same length.
                let len = |(a, b): (usize, usize)| {
                    p.vertices[a]
                        .iter()
                        .zip(&p.vertices[b])
                        .map(|(x, y)| (x - y).powi(2))
                        .sum::<f64>()
                };
                let l0 = len(p.edges[0]);
                assert!(p.edges.iter().all(|&e| (len(e) - l0).abs() < 1e-9));
            }
        }
        // The tesseract has 8 cubic cells.
        assert_eq!(f_vector(Family::Cube, 4), vec![16, 32, 24, 8]);
    }

    #[test]
    fn slicing_a_tesseract_through_its_centre_gives_a_cube() {
        let p = build(Family::Cube, 4).unwrap();
        // The cut meets the 12 squares that span the last axis: the 12 edges of a cube.
        assert_eq!(slice(&p, 0.0).len(), 12);
    }
}
