//! Scalar fields on a grid: level curves by marching squares (sampled: a level set smaller
//! than one cell can be missed, and saddles are resolved by the cell centre).

/// Line segments `[x0, y0, x1, y1]` where the field crosses `level`. `values` is row-major,
/// row 0 at `y.0`, `nx × ny` samples spanning `x` and `y`.
pub fn marching_squares(
    values: &[f64],
    nx: usize,
    ny: usize,
    x: (f64, f64),
    y: (f64, f64),
    level: f64,
) -> Vec<[f64; 4]> {
    let mut out = Vec::new();
    if nx < 2 || ny < 2 {
        return out;
    }
    let dx = (x.1 - x.0) / (nx - 1) as f64;
    let dy = (y.1 - y.0) / (ny - 1) as f64;
    let v = |i: usize, j: usize| values[j * nx + i] - level;
    for j in 0..ny - 1 {
        for i in 0..nx - 1 {
            // Corners counter-clockwise from bottom-left.
            let c = [v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)];
            if c.iter().any(|t| !t.is_finite()) {
                continue;
            }
            let p = [
                (x.0 + i as f64 * dx, y.0 + j as f64 * dy),
                (x.0 + (i + 1) as f64 * dx, y.0 + j as f64 * dy),
                (x.0 + (i + 1) as f64 * dx, y.0 + (j + 1) as f64 * dy),
                (x.0 + i as f64 * dx, y.0 + (j + 1) as f64 * dy),
            ];
            let mut case = 0;
            for (k, t) in c.iter().enumerate() {
                if *t > 0.0 {
                    case |= 1 << k;
                }
            }
            if case == 0 || case == 15 {
                continue;
            }
            // Crossing point on edge k (corner k to corner k+1).
            let edge = |k: usize| {
                let (a, b) = (c[k], c[(k + 1) % 4]);
                let t = if a == b { 0.5 } else { a / (a - b) };
                let (pa, pb) = (p[k], p[(k + 1) % 4]);
                (pa.0 + t * (pb.0 - pa.0), pa.1 + t * (pb.1 - pa.1))
            };
            let mut seg = |a: usize, b: usize| {
                let (s, e) = (edge(a), edge(b));
                out.push([s.0, s.1, e.0, e.1]);
            };
            let centre = c.iter().sum::<f64>() / 4.0 > 0.0;
            match case {
                1 | 14 => seg(3, 0),
                2 | 13 => seg(0, 1),
                3 | 12 => seg(3, 1),
                4 | 11 => seg(1, 2),
                6 | 9 => seg(0, 2),
                7 | 8 => seg(2, 3),
                5 => {
                    if centre {
                        seg(3, 2);
                        seg(0, 1);
                    } else {
                        seg(3, 0);
                        seg(1, 2);
                    }
                }
                10 => {
                    if centre {
                        seg(0, 3);
                        seg(1, 2);
                    } else {
                        seg(0, 1);
                        seg(2, 3);
                    }
                }
                _ => {}
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unit_circle_segments_lie_on_the_circle() {
        let n = 41;
        let mut vals = Vec::new();
        for j in 0..n {
            for i in 0..n {
                let (x, y) = (-2.0 + 4.0 * i as f64 / 40.0, -2.0 + 4.0 * j as f64 / 40.0);
                vals.push(x * x + y * y - 1.0);
            }
        }
        let segs = marching_squares(&vals, n, n, (-2.0, 2.0), (-2.0, 2.0), 0.0);
        assert!(segs.len() > 20);
        for s in segs {
            let r = (s[0] * s[0] + s[1] * s[1]).sqrt();
            assert!((r - 1.0).abs() < 0.02, "{r}");
        }
    }
}
