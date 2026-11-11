//! Closed (and one bounded) surfaces as triangle meshes, and the critical points of the
//! height function on them.
//!
//! Heights are compared with ties broken by vertex number, so the height function is
//! generic. Each vertex `v` gets Banchoff's index `1 − e↓ + t↓`, counting the edges and
//! triangles in which `v` is the highest vertex: +1 at a minimum or maximum, −1 at a
//! saddle (−k at a k-fold saddle), 0 at a regular point. The indices add up to the Euler
//! characteristic `V − E + F` of the mesh, so `minima − saddles + maxima = χ` holds
//! exactly. The counts are those of the piecewise-linear surface (exact), which follows
//! the smooth one closely enough here that no spurious pairs appear (tested).
//!
//! Orientability and boundary are read off the mesh, so the genus or number of
//! cross-caps follows from `χ = 2 − 2g − b` or `χ = 2 − k − b`.
//!
//! Each surface is posed so the count is the least its shape allows: `2 − χ` saddles
//! between one minimum and one maximum, except Boy's surface. By Kuiper's theorem no
//! immersion of the projective plane is tight, so its height has at least five critical
//! points (here 1 − 2 + 2); the cross-cap escapes that through its two pinch points.

use std::collections::{HashMap, HashSet};
use std::f64::consts::{PI, TAU};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Surface {
    Sphere,
    Torus,
    DoubleTorus,
    TripleTorus,
    Boy,
    CrossCap,
    Klein,
    Figure8,
    Mobius,
}

pub const ALL: [Surface; 9] = [
    Surface::Sphere,
    Surface::Torus,
    Surface::DoubleTorus,
    Surface::TripleTorus,
    Surface::Boy,
    Surface::CrossCap,
    Surface::Klein,
    Surface::Figure8,
    Surface::Mobius,
];

impl Surface {
    pub fn from_name(s: &str) -> Option<Surface> {
        ALL.iter().copied().find(|x| x.name() == s)
    }

    pub fn name(self) -> &'static str {
        match self {
            Surface::Sphere => "sphere",
            Surface::Torus => "torus",
            Surface::DoubleTorus => "double-torus",
            Surface::TripleTorus => "triple-torus",
            Surface::Boy => "boy",
            Surface::CrossCap => "cross-cap",
            Surface::Klein => "klein",
            Surface::Figure8 => "figure-8-klein",
            Surface::Mobius => "mobius",
        }
    }
}

pub struct Mesh {
    pub pos: Vec<[f64; 3]>,
    pub tris: Vec<[usize; 3]>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Kind {
    Minimum,
    Saddle,
    Maximum,
}

#[derive(Debug, Clone)]
pub struct Critical {
    pub vertex: usize,
    pub kind: Kind,
    /// Banchoff's index: +1 for an extremum, −k for a k-fold saddle.
    pub index: i32,
}

pub struct Facts {
    pub vertices: usize,
    pub edges: usize,
    pub faces: usize,
    pub euler: i64,
    pub orientable: bool,
    pub boundaries: usize,
    pub criticals: Vec<Critical>,
}

/// Builds the mesh at a level of detail from 1 (coarse) to 3, scaled into the cube
/// [−1, 1]³ and tilted so that `z` is the height to sweep.
pub fn build(s: Surface, detail: usize) -> Mesh {
    let d = detail.clamp(1, 3);
    let mut m = match s {
        Surface::Sphere => sphere_like(8 + 4 * d, false, |p| p),
        Surface::Torus => grid(
            24 + 12 * d,
            12 + 6 * d,
            (0.0, TAU),
            (0.0, TAU),
            Some(|j, _| j),
            true,
            |u, v| {
                let r = 1.0 + 0.42 * v.cos();
                [r * u.cos(), r * u.sin(), 0.42 * v.sin()]
            },
        ),
        Surface::DoubleTorus => tori(2, 10 + 4 * d),
        Surface::TripleTorus => tori(3, 10 + 4 * d),
        Surface::Boy => sphere_like(8 + 4 * d, true, boy),
        Surface::CrossCap => sphere_like(8 + 4 * d, true, |[x, y, z]| {
            [y * z, 2.0 * x * y, x * x - y * y]
        }),
        Surface::Klein => grid(
            24 + 12 * d,
            16 + 8 * d,
            (0.0, PI),
            (0.0, TAU),
            // (0, v) is glued to (π, π − v).
            Some(|j, n| (n + n / 2 - j) % n),
            true,
            bottle,
        ),
        Surface::Figure8 => grid(
            24 + 12 * d,
            16 + 8 * d,
            (0.0, TAU),
            (0.0, TAU),
            // (0, v) is glued to (2π, −v).
            Some(|j, n| (n - j) % n),
            true,
            |u, v| {
                let (c, s) = ((u / 2.0).cos(), (u / 2.0).sin());
                let r = 2.0 + c * v.sin() - s * (2.0 * v).sin();
                [r * u.cos(), r * u.sin(), s * v.sin() + c * (2.0 * v).sin()]
            },
        ),
        Surface::Mobius => grid(
            36 + 12 * d,
            4 + 2 * d,
            (0.0, TAU),
            (-1.0, 1.0),
            Some(|j, n| n - j),
            false,
            |u, v| {
                let r = 1.0 + 0.45 * v * (u / 2.0).cos();
                [r * u.cos(), r * u.sin(), 0.45 * v * (u / 2.0).sin()]
            },
        ),
    };
    let (a, b) = tilt(s);
    fit_and_tilt(&mut m, a, b);
    m
}

/// The tilt about x, then about y, that shows each surface's handles to the sweep.
fn tilt(s: Surface) -> (f64, f64) {
    match s {
        Surface::Sphere => (0.3, 0.2),
        Surface::Torus => (1.2, 0.17),
        // The chain stands on end, so each hole costs exactly two saddles.
        Surface::DoubleTorus | Surface::TripleTorus => (0.0, 1.56),
        Surface::Boy => (-1.17, -1.30),
        Surface::CrossCap => (0.19, 0.27),
        Surface::Klein => (0.17, 0.11),
        Surface::Figure8 => (0.91, -0.26),
        Surface::Mobius => (0.42, 0.21),
    }
}

fn fit_and_tilt(m: &mut Mesh, a: f64, b: f64) {
    let (ca, sa, cb, sb) = (a.cos(), a.sin(), b.cos(), b.sin());
    for p in &mut m.pos {
        let [x, y, z] = *p;
        let (y, z) = (ca * y - sa * z, sa * y + ca * z);
        let (x, z) = (cb * x + sb * z, -sb * x + cb * z);
        *p = [x, y, z];
    }
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for p in &m.pos {
        for k in 0..3 {
            lo[k] = lo[k].min(p[k]);
            hi[k] = hi[k].max(p[k]);
        }
    }
    let half = (0..3).map(|k| hi[k] - lo[k]).fold(0.0, f64::max) / 2.0;
    for p in &mut m.pos {
        for k in 0..3 {
            p[k] = (p[k] - (lo[k] + hi[k]) / 2.0) / half;
        }
    }
}

/// A rectangle of parameters glued into a surface: `v` wraps when `wrap_v`, and the last
/// row in `u` is glued to the first with column `j` going to `glue(j, nv)`.
#[allow(clippy::too_many_arguments)]
fn grid(
    nu: usize,
    nv: usize,
    (u0, u1): (f64, f64),
    (v0, v1): (f64, f64),
    glue: Option<fn(usize, usize) -> usize>,
    wrap_v: bool,
    f: impl Fn(f64, f64) -> [f64; 3],
) -> Mesh {
    let cols = if wrap_v { nv } else { nv + 1 };
    let rows = if glue.is_some() { nu } else { nu + 1 };
    let mut pos = Vec::with_capacity(rows * cols);
    for i in 0..rows {
        for j in 0..cols {
            let u = u0 + (u1 - u0) * i as f64 / nu as f64;
            let v = v0 + (v1 - v0) * j as f64 / nv as f64;
            pos.push(f(u, v));
        }
    }
    let id = |i: usize, j: usize| -> usize {
        let j = if wrap_v { j % nv } else { j };
        match glue {
            Some(g) if i == nu => g(j, nv) % cols,
            _ => i * cols + j,
        }
    };
    let mut tris = Vec::with_capacity(2 * nu * nv);
    for i in 0..nu {
        for j in 0..nv {
            let (a, b, c, d) = (id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
            tris.push([a, b, c]);
            tris.push([a, c, d]);
        }
    }
    Mesh { pos, tris }
}

/// A sphere from a subdivided octahedron, or the projective plane when antipodal points
/// are identified; `f` places each point of the unit sphere (it must be even for the
/// projective plane).
fn sphere_like(m: usize, projective: bool, f: impl Fn([f64; 3]) -> [f64; 3]) -> Mesh {
    let m = m as i64;
    let mut ids: HashMap<(i64, i64, i64), usize> = HashMap::new();
    let mut pos = Vec::new();
    let mut seen: HashSet<[usize; 3]> = HashSet::new();
    let mut tris = Vec::new();
    let mut vertex = |k: (i64, i64, i64)| -> usize {
        let k = if projective {
            k.max((-k.0, -k.1, -k.2))
        } else {
            k
        };
        *ids.entry(k).or_insert_with(|| {
            let n = ((k.0 * k.0 + k.1 * k.1 + k.2 * k.2) as f64).sqrt();
            pos.push(f([k.0 as f64 / n, k.1 as f64 / n, k.2 as f64 / n]));
            pos.len() - 1
        })
    };
    for oct in 0..8 {
        let s = [
            if oct & 1 == 0 { 1 } else { -1 },
            if oct & 2 == 0 { 1 } else { -1 },
            if oct & 4 == 0 { 1 } else { -1 },
        ];
        let at = |i: i64, j: i64| (s[0] * i, s[1] * j, s[2] * (m - i - j));
        for i in 0..m {
            for j in 0..m - i {
                let mut faces = vec![[at(i, j), at(i + 1, j), at(i, j + 1)]];
                if i + j + 2 <= m {
                    faces.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
                }
                for [a, b, c] in faces {
                    let t = [vertex(a), vertex(b), vertex(c)];
                    let mut key = t;
                    key.sort_unstable();
                    if seen.insert(key) {
                        tris.push(t);
                    }
                }
            }
        }
    }
    Mesh { pos, tris }
}

/// Boy's surface by the Bryant–Kusner parametrisation, on the unit sphere through the
/// disc `w = (x + iy)/(1 + |z|)`, whose boundary circle is glued antipodally.
fn boy([x, y, z]: [f64; 3]) -> [f64; 3] {
    let (x, y) = if z < 0.0 { (-x, -y) } else { (x, y) };
    let d = 1.0 + z.abs();
    let w = (x / d, y / d);
    let mul = |a: (f64, f64), b: (f64, f64)| (a.0 * b.0 - a.1 * b.1, a.0 * b.1 + a.1 * b.0);
    let div = |a: (f64, f64), b: (f64, f64)| {
        let n = b.0 * b.0 + b.1 * b.1;
        ((a.0 * b.0 + a.1 * b.1) / n, (a.1 * b.0 - a.0 * b.1) / n)
    };
    let w2 = mul(w, w);
    let w3 = mul(w2, w);
    let w4 = mul(w2, w2);
    let w6 = mul(w3, w3);
    let s5 = 5f64.sqrt();
    let den = (w6.0 + s5 * w3.0 - 1.0, w6.1 + s5 * w3.1);
    let g1 = -1.5 * div(mul(w, (1.0 - w4.0, -w4.1)), den).1;
    let g2 = -1.5 * div(mul(w, (1.0 + w4.0, w4.1)), den).0;
    let g3 = div((1.0 + w6.0, w6.1), den).1 - 0.5;
    let g = g1 * g1 + g2 * g2 + g3 * g3;
    [g1 / g, g2 / g, g3 / g]
}

/// The classic Klein bottle (u in [0, π), v in [0, 2π)).
fn bottle(u: f64, v: f64) -> [f64; 3] {
    let (cu, su, cv, sv) = (u.cos(), u.sin(), v.cos(), v.sin());
    let c2 = cu * cu;
    let c4 = c2 * c2;
    let c6 = c4 * c2;
    let x = -2.0 / 15.0
        * cu
        * (3.0 * cv - 30.0 * su + 90.0 * c4 * su - 60.0 * c6 * su + 5.0 * cu * cv * su);
    let y = -1.0 / 15.0
        * su
        * (3.0 * cv - 3.0 * c2 * cv - 48.0 * c4 * cv + 48.0 * c6 * cv - 60.0 * su
            + 5.0 * cu * cv * su
            - 5.0 * c2 * cu * cv * su
            - 80.0 * c4 * cu * cv * su
            + 80.0 * c6 * cu * cv * su);
    let z = 2.0 / 15.0 * (3.0 + 5.0 * cu * su) * sv;
    [x, y, z]
}

/// A chain of `g` overlapping tori, joined by a smooth minimum: a surface of genus `g`.
fn tori(g: usize, n: usize) -> Mesh {
    let (big, small) = (0.62, 0.24);
    let gap = 2.0 * big + small;
    let width = gap * (g - 1) as f64;
    let field = move |[x, y, z]: [f64; 3]| {
        let mut d = f64::INFINITY;
        for i in 0..g {
            let cx = -width / 2.0 + gap * i as f64;
            let r = ((x - cx).hypot(y) - big).hypot(z) - small;
            // Polynomial smooth minimum, so the joins have no crease.
            let k = 0.12;
            let h = (k - (d - r).abs()).max(0.0) / k;
            d = d.min(r) - h * h * k / 4.0;
        }
        d
    };
    let ext = width / 2.0 + big + small + 0.1;
    let nx = n * (g + 1);
    marching(
        field,
        [-ext, -(big + small + 0.1), -(small + 0.1)],
        [ext, big + small + 0.1, small + 0.1],
        [nx, 2 * n, n / 2 + 2],
    )
}

/// The zero set of `f` by marching tetrahedra (six per cube, all sharing the main
/// diagonal, so neighbouring cubes agree). The result is a closed piecewise-linear surface.
fn marching(f: impl Fn([f64; 3]) -> f64, lo: [f64; 3], hi: [f64; 3], n: [usize; 3]) -> Mesh {
    let (nx, ny, nz) = (n[0] + 1, n[1] + 1, n[2] + 1);
    let at = |i: usize, j: usize, k: usize| -> [f64; 3] {
        [
            lo[0] + (hi[0] - lo[0]) * i as f64 / n[0] as f64,
            lo[1] + (hi[1] - lo[1]) * j as f64 / n[1] as f64,
            lo[2] + (hi[2] - lo[2]) * k as f64 / n[2] as f64,
        ]
    };
    let mut val = vec![0.0; nx * ny * nz];
    for k in 0..nz {
        for j in 0..ny {
            for i in 0..nx {
                let v = f(at(i, j, k));
                // A grid value of exactly zero would pinch the surface; nudge it outside.
                val[(k * ny + j) * nx + i] = if v == 0.0 { 1e-12 } else { v };
            }
        }
    }
    let mut ids: HashMap<(usize, usize), usize> = HashMap::new();
    let mut pos: Vec<[f64; 3]> = Vec::new();
    let mut tris = Vec::new();
    let perms: [[usize; 3]; 6] = [
        [1, 2, 4],
        [1, 4, 2],
        [2, 1, 4],
        [2, 4, 1],
        [4, 1, 2],
        [4, 2, 1],
    ];
    for k in 0..n[2] {
        for j in 0..n[1] {
            for i in 0..n[0] {
                let corner = |c: usize| -> usize {
                    let (di, dj, dk) = (c & 1, (c >> 1) & 1, (c >> 2) & 1);
                    ((k + dk) * ny + j + dj) * nx + i + di
                };
                for p in perms {
                    let tet = [corner(0), corner(p[0]), corner(p[0] | p[1]), corner(7)];
                    let inside: Vec<usize> =
                        tet.iter().copied().filter(|&g| val[g] < 0.0).collect();
                    let outside: Vec<usize> =
                        tet.iter().copied().filter(|&g| val[g] >= 0.0).collect();
                    let mut edge = |a: usize, b: usize| -> usize {
                        let key = (a.min(b), a.max(b));
                        *ids.entry(key).or_insert_with(|| {
                            let pa = coords(a, nx, ny, &at);
                            let pb = coords(b, nx, ny, &at);
                            let t = val[a] / (val[a] - val[b]);
                            pos.push([
                                pa[0] + t * (pb[0] - pa[0]),
                                pa[1] + t * (pb[1] - pa[1]),
                                pa[2] + t * (pb[2] - pa[2]),
                            ]);
                            pos.len() - 1
                        })
                    };
                    match (inside.len(), outside.len()) {
                        (1, 3) => {
                            let o = inside[0];
                            tris.push([
                                edge(o, outside[0]),
                                edge(o, outside[1]),
                                edge(o, outside[2]),
                            ]);
                        }
                        (3, 1) => {
                            let o = outside[0];
                            tris.push([edge(o, inside[0]), edge(o, inside[1]), edge(o, inside[2])]);
                        }
                        (2, 2) => {
                            let (a, b, c, d) = (inside[0], inside[1], outside[0], outside[1]);
                            let (ac, ad, bd, bc) = (edge(a, c), edge(a, d), edge(b, d), edge(b, c));
                            tris.push([ac, ad, bd]);
                            tris.push([ac, bd, bc]);
                        }
                        _ => {}
                    }
                }
            }
        }
    }
    Mesh { pos, tris }
}

fn coords(
    g: usize,
    nx: usize,
    ny: usize,
    at: &impl Fn(usize, usize, usize) -> [f64; 3],
) -> [f64; 3] {
    at(g % nx, (g / nx) % ny, g / (nx * ny))
}

/// Counts, orientability, boundary and the critical points of the height `z`.
pub fn study(m: &Mesh) -> Facts {
    let n = m.pos.len();
    let mut order: Vec<usize> = (0..n).collect();
    order.sort_by(|&a, &b| m.pos[a][2].total_cmp(&m.pos[b][2]).then(a.cmp(&b)));
    let mut rank = vec![0; n];
    for (r, &v) in order.iter().enumerate() {
        rank[v] = r;
    }
    let top = |vs: &[usize]| *vs.iter().max_by_key(|&&v| rank[v]).unwrap();
    let mut edge_tris: HashMap<(usize, usize), Vec<(usize, bool)>> = HashMap::new();
    let mut e_down = vec![0i32; n];
    let mut t_down = vec![0i32; n];
    let mut lower = vec![false; n];
    let mut upper = vec![false; n];
    for (ti, t) in m.tris.iter().enumerate() {
        t_down[top(t)] += 1;
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            edge_tris
                .entry((a.min(b), a.max(b)))
                .or_default()
                .push((ti, a < b));
        }
    }
    for &(a, b) in edge_tris.keys() {
        let (hi, lo) = if rank[a] > rank[b] { (a, b) } else { (b, a) };
        e_down[hi] += 1;
        lower[hi] = true;
        upper[lo] = true;
    }
    let mut criticals = Vec::new();
    for &v in &order {
        let index = 1 - e_down[v] + t_down[v];
        let kind = match index {
            0 => continue,
            i if i < 0 => Kind::Saddle,
            _ if !lower[v] => Kind::Minimum,
            _ if !upper[v] => Kind::Maximum,
            _ => continue,
        };
        criticals.push(Critical {
            vertex: v,
            kind,
            index,
        });
    }
    // Boundary edges lie on one triangle; their loops are the boundary components.
    let border: Vec<(usize, usize)> = edge_tris
        .iter()
        .filter(|(_, ts)| ts.len() == 1)
        .map(|(&e, _)| e)
        .collect();
    let boundaries = loops(&border);
    // Orient triangles across shared edges; a contradiction means one-sided.
    let mut flip: Vec<Option<bool>> = vec![None; m.tris.len()];
    let mut orientable = true;
    for seed in 0..m.tris.len() {
        if flip[seed].is_some() {
            continue;
        }
        flip[seed] = Some(false);
        let mut stack = vec![seed];
        while let Some(t) = stack.pop() {
            let ft = flip[t].unwrap();
            let tri = m.tris[t];
            for k in 0..3 {
                let (a, b) = (tri[k], tri[(k + 1) % 3]);
                let dir_t = (a < b) ^ ft;
                for &(o, forward) in &edge_tris[&(a.min(b), a.max(b))] {
                    if o == t {
                        continue;
                    }
                    // Neighbours must run the shared edge the other way.
                    let want = forward == dir_t;
                    match flip[o] {
                        None => {
                            flip[o] = Some(want);
                            stack.push(o);
                        }
                        Some(f) if f != want => orientable = false,
                        _ => {}
                    }
                }
            }
        }
    }
    let (v, e, f) = (n, edge_tris.len(), m.tris.len());
    Facts {
        vertices: v,
        edges: e,
        faces: f,
        euler: v as i64 - e as i64 + f as i64,
        orientable,
        boundaries,
        criticals,
    }
}

fn loops(edges: &[(usize, usize)]) -> usize {
    let mut parent: HashMap<usize, usize> = HashMap::new();
    fn find(p: &mut HashMap<usize, usize>, x: usize) -> usize {
        let mut r = x;
        while let Some(&q) = p.get(&r) {
            if q == r {
                break;
            }
            r = q;
        }
        p.insert(x, r);
        r
    }
    for &(a, b) in edges {
        parent.entry(a).or_insert(a);
        parent.entry(b).or_insert(b);
        let (ra, rb) = (find(&mut parent, a), find(&mut parent, b));
        if ra != rb {
            parent.insert(ra, rb);
        }
    }
    let keys: Vec<usize> = parent.keys().copied().collect();
    keys.into_iter()
        .map(|k| find(&mut parent, k))
        .collect::<HashSet<_>>()
        .len()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn manifold(m: &Mesh) {
        let mut count: HashMap<(usize, usize), usize> = HashMap::new();
        for t in &m.tris {
            assert!(t[0] != t[1] && t[1] != t[2] && t[0] != t[2]);
            for k in 0..3 {
                let (a, b) = (t[k], t[(k + 1) % 3]);
                *count.entry((a.min(b), a.max(b))).or_default() += 1;
            }
        }
        assert!(count.values().all(|&c| c == 1 || c == 2));
    }

    #[test]
    fn every_surface_has_its_topology_and_its_morse_count() {
        // (surface, χ, orientable, boundaries, minima, saddles, maxima)
        let want = [
            (Surface::Sphere, 2, true, 0, 1, 0, 1),
            (Surface::Torus, 0, true, 0, 1, 2, 1),
            (Surface::DoubleTorus, -2, true, 0, 1, 4, 1),
            (Surface::TripleTorus, -4, true, 0, 1, 6, 1),
            // Kuiper: no immersed projective plane is tight, so Boy's surface needs five.
            (Surface::Boy, 1, false, 0, 1, 2, 2),
            (Surface::CrossCap, 1, false, 0, 1, 1, 1),
            (Surface::Klein, 0, false, 0, 1, 2, 1),
            (Surface::Figure8, 0, false, 0, 1, 2, 1),
            (Surface::Mobius, 0, false, 1, 1, 1, 0),
        ];
        for detail in 1..=3 {
            for &(s, chi, orientable, boundaries, mins, saddles, maxs) in &want {
                let m = build(s, detail);
                manifold(&m);
                let f = study(&m);
                let count = |k: Kind| -> i32 {
                    f.criticals
                        .iter()
                        .filter(|c| c.kind == k)
                        .map(|c| c.index.abs())
                        .sum()
                };
                let got = (
                    count(Kind::Minimum),
                    count(Kind::Saddle),
                    count(Kind::Maximum),
                );
                assert_eq!(f.euler, chi, "{s:?} detail {detail}");
                assert_eq!(got.0 - got.1 + got.2, chi as i32, "{s:?} detail {detail}");
                assert_eq!(f.orientable, orientable, "{s:?}");
                assert_eq!(f.boundaries, boundaries, "{s:?}");
                assert_eq!(got, (mins, saddles, maxs), "{s:?} detail {detail}");
            }
        }
    }
}
