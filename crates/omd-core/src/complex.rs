//! Complex evaluation for the complex plane: `f(z)` over a grid, zeros and poles found by
//! the winding of the argument around each grid cell (sampled), and contour integrals
//! around circles by the trapezoidal rule (numerical; spectrally accurate for analytic
//! integrands on a circle). The name `i` is the imaginary unit in complex mode.

use crate::error::{Error, Result};
use crate::expr::{Expr, Func};
use std::f64::consts::{PI, TAU};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct C {
    pub re: f64,
    pub im: f64,
}

pub const I: C = C { re: 0.0, im: 1.0 };
const ONE: C = C { re: 1.0, im: 0.0 };

// Named methods keep the evaluator readable as a chain of calls.
#[allow(clippy::should_implement_trait)]
impl C {
    pub fn new(re: f64, im: f64) -> C {
        C { re, im }
    }
    pub fn real(re: f64) -> C {
        C { re, im: 0.0 }
    }
    pub fn add(self, o: C) -> C {
        C::new(self.re + o.re, self.im + o.im)
    }
    pub fn sub(self, o: C) -> C {
        C::new(self.re - o.re, self.im - o.im)
    }
    pub fn mul(self, o: C) -> C {
        C::new(
            self.re * o.re - self.im * o.im,
            self.re * o.im + self.im * o.re,
        )
    }
    pub fn scale(self, k: f64) -> C {
        C::new(self.re * k, self.im * k)
    }
    pub fn div(self, o: C) -> C {
        let d = o.re * o.re + o.im * o.im;
        if d == 0.0 {
            return C::new(f64::NAN, f64::NAN);
        }
        C::new(
            (self.re * o.re + self.im * o.im) / d,
            (self.im * o.re - self.re * o.im) / d,
        )
    }
    pub fn abs(self) -> f64 {
        self.re.hypot(self.im)
    }
    pub fn arg(self) -> f64 {
        self.im.atan2(self.re)
    }
    pub fn is_finite(self) -> bool {
        self.re.is_finite() && self.im.is_finite()
    }
    pub fn exp(self) -> C {
        let r = self.re.exp();
        C::new(r * self.im.cos(), r * self.im.sin())
    }
    /// Principal logarithm; undefined at 0.
    pub fn ln(self) -> C {
        if self.re == 0.0 && self.im == 0.0 {
            return C::new(f64::NAN, f64::NAN);
        }
        C::new(self.abs().ln(), self.arg())
    }
    pub fn powi(self, k: i32) -> C {
        if k < 0 {
            return ONE.div(self.powi(-k));
        }
        let (mut base, mut e, mut acc) = (self, k as u32, ONE);
        while e > 0 {
            if e & 1 == 1 {
                acc = acc.mul(base);
            }
            base = base.mul(base);
            e >>= 1;
        }
        acc
    }
    /// Principal power `exp(w ln z)`; `0^w` is 0 for Re w > 0.
    pub fn pow(self, w: C) -> C {
        if self.re == 0.0 && self.im == 0.0 {
            return if w.re > 0.0 {
                C::real(0.0)
            } else {
                C::new(f64::NAN, f64::NAN)
            };
        }
        w.mul(self.ln()).exp()
    }
    pub fn sqrt(self) -> C {
        let r = self.abs();
        let re = ((r + self.re) / 2.0).sqrt();
        let im = ((r - self.re) / 2.0).sqrt().copysign(self.im);
        C::new(
            re,
            if self.im == 0.0 && self.re >= 0.0 {
                0.0
            } else {
                im
            },
        )
    }
    pub fn sin(self) -> C {
        C::new(
            self.re.sin() * self.im.cosh(),
            self.re.cos() * self.im.sinh(),
        )
    }
    pub fn cos(self) -> C {
        C::new(
            self.re.cos() * self.im.cosh(),
            -self.re.sin() * self.im.sinh(),
        )
    }
    pub fn sinh(self) -> C {
        C::new(
            self.re.sinh() * self.im.cos(),
            self.re.cosh() * self.im.sin(),
        )
    }
    pub fn cosh(self) -> C {
        C::new(
            self.re.cosh() * self.im.cos(),
            self.re.sinh() * self.im.sin(),
        )
    }
    pub fn apply(self, f: Func) -> C {
        let z = self;
        let nan = C::new(f64::NAN, f64::NAN);
        match f {
            Func::Sin => z.sin(),
            Func::Cos => z.cos(),
            Func::Tan => z.sin().div(z.cos()),
            Func::Sec => ONE.div(z.cos()),
            Func::Csc => ONE.div(z.sin()),
            Func::Cot => z.cos().div(z.sin()),
            Func::Sinh => z.sinh(),
            Func::Cosh => z.cosh(),
            Func::Tanh => z.sinh().div(z.cosh()),
            Func::Exp => z.exp(),
            Func::Ln => z.ln(),
            // asin z = -i ln(iz + sqrt(1 - z²)), acos z = π/2 - asin z,
            // atan z = (i/2) ln((i + z)/(i - z)).
            Func::Asin => {
                let w = I.mul(z).add(ONE.sub(z.mul(z)).sqrt()).ln();
                C::new(w.im, -w.re)
            }
            Func::Acos => {
                let w = I.mul(z).add(ONE.sub(z.mul(z)).sqrt()).ln();
                C::new(PI / 2.0 - w.im, w.re)
            }
            Func::Atan => {
                let w = I.add(z).div(I.sub(z)).ln();
                C::new(-w.im / 2.0, w.re / 2.0)
            }
            Func::Abs => C::real(z.abs()),
            Func::Sign => {
                let r = z.abs();
                if r == 0.0 {
                    C::real(0.0)
                } else {
                    z.scale(1.0 / r)
                }
            }
            Func::Floor => C::new(z.re.floor(), z.im.floor()),
            Func::Ceil => C::new(z.re.ceil(), z.im.ceil()),
            // Real axis only: off it the result is left undefined rather than guessed.
            Func::Erf if z.im == 0.0 => C::real(crate::expr::erf(z.re)),
            Func::Erf => nan,
        }
        .finite_or(nan)
    }
    fn finite_or(self, other: C) -> C {
        if self.is_finite() { self } else { other }
    }
}

#[derive(Clone, Debug)]
enum Op {
    Push(C),
    Load(usize),
    Add(usize),
    Mul(usize),
    Powi(i32),
    Pow,
    Call(Func),
}

/// A compiled complex function; `slots[0]` is the complex variable, the rest are real
/// parameters.
#[derive(Clone, Debug)]
pub struct CProgram {
    ops: Vec<Op>,
}

impl CProgram {
    pub fn compile(e: &Expr, slots: &[String]) -> Result<CProgram> {
        let mut ops = Vec::new();
        emit(e, slots, &mut ops)?;
        Ok(CProgram { ops })
    }

    pub fn eval(&self, values: &[C]) -> C {
        let mut st: Vec<C> = Vec::with_capacity(16);
        for op in &self.ops {
            match *op {
                Op::Push(v) => st.push(v),
                Op::Load(i) => st.push(values[i]),
                Op::Add(n) => {
                    let at = st.len() - n;
                    let s = st[at..].iter().fold(C::real(0.0), |a, b| a.add(*b));
                    st.truncate(at);
                    st.push(s);
                }
                Op::Mul(n) => {
                    let at = st.len() - n;
                    let p = st[at..].iter().fold(ONE, |a, b| a.mul(*b));
                    st.truncate(at);
                    st.push(p);
                }
                Op::Powi(k) => {
                    let b = st.pop().expect("stack");
                    st.push(b.powi(k));
                }
                Op::Pow => {
                    let w = st.pop().expect("stack");
                    let b = st.pop().expect("stack");
                    st.push(b.pow(w));
                }
                Op::Call(f) => {
                    let a = st.pop().expect("stack");
                    st.push(a.apply(f));
                }
            }
        }
        st.pop().unwrap_or(C::new(f64::NAN, f64::NAN))
    }
}

fn emit(e: &Expr, slots: &[String], ops: &mut Vec<Op>) -> Result<()> {
    match e {
        Expr::Rat(q) => ops.push(Op::Push(C::real(q.to_f64()))),
        Expr::Float(v) => ops.push(Op::Push(C::real(*v))),
        Expr::Const(c) => ops.push(Op::Push(C::real(c.value()))),
        Expr::Var(v) if v == "i" => ops.push(Op::Push(I)),
        Expr::Var(v) => {
            let i = slots
                .iter()
                .position(|s| s == v)
                .ok_or_else(|| Error::invalid(format!("Give a value for {v}")))?;
            ops.push(Op::Load(i));
        }
        Expr::Add(xs) | Expr::Mul(xs) => {
            for x in xs {
                emit(x, slots, ops)?;
            }
            ops.push(if matches!(e, Expr::Add(_)) {
                Op::Add(xs.len())
            } else {
                Op::Mul(xs.len())
            });
        }
        Expr::Pow(b, x) => {
            emit(b, slots, ops)?;
            match x.as_rat() {
                Some(q) if q.is_int() && q.numer().abs() <= 64 => {
                    ops.push(Op::Powi(q.numer() as i32))
                }
                _ => {
                    emit(x, slots, ops)?;
                    ops.push(Op::Pow);
                }
            }
        }
        Expr::Func(f, a) => {
            emit(a, slots, ops)?;
            ops.push(Op::Call(*f));
        }
    }
    Ok(())
}

pub struct Grid {
    pub re: Vec<f64>,
    pub im: Vec<f64>,
    pub zeros: Vec<(C, i32)>,
    pub poles: Vec<(C, i32)>,
}

/// Samples `width × height` points; row 0 is the top (largest imaginary part).
pub fn grid(p: &CProgram, values: &[C], center: C, span: f64, width: usize, height: usize) -> Grid {
    let step = span / (width.max(2) - 1) as f64;
    let x0 = center.re - span / 2.0;
    let y0 = center.im + step * (height - 1) as f64 / 2.0;
    let mut vals = values.to_vec();
    let mut re = Vec::with_capacity(width * height);
    let mut im = Vec::with_capacity(width * height);
    for j in 0..height {
        for i in 0..width {
            vals[0] = C::new(x0 + i as f64 * step, y0 - j as f64 * step);
            let w = p.eval(&vals);
            re.push(w.re);
            im.push(w.im);
        }
    }
    // Winding number of arg f around each cell: +k for a zero of order k, −k for a pole.
    let at = |i: usize, j: usize| C::new(re[j * width + i], im[j * width + i]);
    let wrap = |a: f64| {
        let mut d = a;
        while d > PI {
            d -= TAU;
        }
        while d < -PI {
            d += TAU;
        }
        d
    };
    let (mut zeros, mut poles) = (Vec::new(), Vec::new());
    for j in 0..height.saturating_sub(1) {
        for i in 0..width.saturating_sub(1) {
            // Counter-clockwise in the plane: bottom-left, bottom-right, top-right, top-left.
            let corners = [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)];
            if corners.iter().any(|c| !c.is_finite() || c.abs() == 0.0) {
                continue;
            }
            let mut turn = 0.0;
            for k in 0..4 {
                turn += wrap(corners[(k + 1) % 4].arg() - corners[k].arg());
            }
            let n = (turn / TAU).round() as i32;
            if n != 0 && zeros.len() + poles.len() < 64 {
                let c = C::new(x0 + (i as f64 + 0.5) * step, y0 - (j as f64 + 0.5) * step);
                if n > 0 {
                    zeros.push((c, n));
                } else {
                    poles.push((c, -n));
                }
            }
        }
    }
    // A zero or pole exactly on a node blanks its four cells; measure it on a small circle.
    for j in 1..height.saturating_sub(1) {
        for i in 1..width.saturating_sub(1) {
            let w = at(i, j);
            if (w.is_finite() && w.abs() != 0.0) || zeros.len() + poles.len() >= 64 {
                continue;
            }
            let c = C::new(x0 + i as f64 * step, y0 - j as f64 * step);
            let ring: Vec<C> = (0..=16)
                .map(|k| {
                    vals[0] = c.add(C::new(0.0, TAU * k as f64 / 16.0).exp().scale(step / 2.0));
                    p.eval(&vals)
                })
                .collect();
            if ring.iter().any(|v| !v.is_finite() || v.abs() == 0.0) {
                continue;
            }
            let turn: f64 = ring.windows(2).map(|v| wrap(v[1].arg() - v[0].arg())).sum();
            let n = (turn / TAU).round() as i32;
            if n > 0 {
                zeros.push((c, n));
            } else if n < 0 {
                poles.push((c, -n));
            }
        }
    }
    Grid {
        re,
        im,
        zeros,
        poles,
    }
}

pub struct Contour {
    pub integral: C,
    /// (1/2πi)∮ f′/f dz, measured as the winding of f(γ) around 0: zeros − poles inside.
    pub winding: i32,
    pub evaluations: usize,
}

/// ∮ f(z) dz around the circle |z − center| = r, counter-clockwise, with `n` points.
pub fn circle(p: &CProgram, values: &[C], center: C, r: f64, n: usize) -> Result<Contour> {
    let mut vals = values.to_vec();
    let mut sum = C::real(0.0);
    let mut turn = 0.0;
    let mut prev: Option<f64> = None;
    let mut first = 0.0;
    let mut sizes = Vec::with_capacity(n);
    for k in 0..n {
        let t = TAU * k as f64 / n as f64;
        let e = C::new(t.cos(), t.sin());
        let z = center.add(e.scale(r));
        vals[0] = z;
        let w = p.eval(&vals);
        if !w.is_finite() || w.abs() > 1e150 {
            return Err(Error::undefined(
                "The circle passes through or too near a singularity",
            ));
        }
        sizes.push(w.abs());
        // dz = i r e^{it} dt
        sum = sum.add(w.mul(I.mul(e).scale(r)));
        let a = w.arg();
        if let Some(pa) = prev {
            let mut d = a - pa;
            while d > PI {
                d -= TAU;
            }
            while d < -PI {
                d += TAU;
            }
            if d.abs() > 2.0 {
                return Err(Error::budget(
                    "Too few points to follow f around this circle",
                ));
            }
            turn += d;
        } else {
            first = a;
        }
        prev = Some(a);
    }
    sizes.sort_by(f64::total_cmp);
    if sizes[n - 1] > 1e8 * sizes[n / 2].max(1e-300) {
        return Err(Error::undefined(
            "The circle passes through or too near a singularity",
        ));
    }
    if let Some(pa) = prev {
        let mut d = first - pa;
        while d > PI {
            d -= TAU;
        }
        while d < -PI {
            d += TAU;
        }
        turn += d;
    }
    Ok(Contour {
        integral: sum.scale(TAU / n as f64),
        winding: (turn / TAU).round() as i32,
        evaluations: n,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;
    use crate::simplify::simplify;

    fn prog(src: &str) -> CProgram {
        CProgram::compile(&simplify(&parse(src).unwrap()), &["z".into()]).unwrap()
    }

    #[test]
    fn identities() {
        let p = prog("e^(i pi) + 1");
        let w = p.eval(&[C::real(0.0)]);
        assert!(w.abs() < 1e-12);
        let p = prog("sin(z)^2 + cos(z)^2");
        assert!((p.eval(&[C::new(0.7, -1.3)]).sub(ONE)).abs() < 1e-12);
    }

    #[test]
    fn zeros_poles_and_residues() {
        // z²−1 over (z − i): zeros at ±1, a pole at i.
        let p = prog("(z^2 - 1)/(z - i)");
        let g = grid(&p, &[C::real(0.0)], C::real(0.0), 4.0, 81, 81);
        assert_eq!(g.zeros.len(), 2);
        assert_eq!(g.poles.len(), 1);
        assert!(g.poles[0].0.sub(I).abs() < 0.1);
        // Residue of 1/z at 0 is 1, so the integral is 2πi.
        let c = circle(&prog("1/z"), &[C::real(0.0)], C::real(0.0), 1.0, 256).unwrap();
        assert!((c.integral.im - TAU).abs() < 1e-10 && c.integral.re.abs() < 1e-10);
        assert_eq!(c.winding, -1);
        let c = circle(&prog("z^3"), &[C::real(0.0)], C::real(0.0), 2.0, 256).unwrap();
        assert!(c.integral.abs() < 1e-9 && c.winding == 3);
        assert!(circle(&prog("1/z"), &[C::real(0.0)], C::real(1.0), 1.0, 4).is_err());
    }
}
