//! Expression tree. Subtraction is `a + (-1)·b`, division is `a · b^(-1)` and
//! `sqrt(x)` is `x^(1/2)`, so every algorithm sees one canonical vocabulary.

use crate::rational::Q;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Constant {
    Pi,
    E,
}

impl Constant {
    pub fn value(self) -> f64 {
        match self {
            Constant::Pi => std::f64::consts::PI,
            Constant::E => std::f64::consts::E,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Func {
    Sin,
    Cos,
    Tan,
    Sec,
    Csc,
    Cot,
    Asin,
    Acos,
    Atan,
    Sinh,
    Cosh,
    Tanh,
    Exp,
    Ln,
    Abs,
    Sign,
    Floor,
    Ceil,
    Erf,
}

impl Func {
    pub const ALL: [Func; 19] = [
        Func::Sin,
        Func::Cos,
        Func::Tan,
        Func::Sec,
        Func::Csc,
        Func::Cot,
        Func::Asin,
        Func::Acos,
        Func::Atan,
        Func::Sinh,
        Func::Cosh,
        Func::Tanh,
        Func::Exp,
        Func::Ln,
        Func::Abs,
        Func::Sign,
        Func::Floor,
        Func::Ceil,
        Func::Erf,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Func::Sin => "sin",
            Func::Cos => "cos",
            Func::Tan => "tan",
            Func::Sec => "sec",
            Func::Csc => "csc",
            Func::Cot => "cot",
            Func::Asin => "asin",
            Func::Acos => "acos",
            Func::Atan => "atan",
            Func::Sinh => "sinh",
            Func::Cosh => "cosh",
            Func::Tanh => "tanh",
            Func::Exp => "exp",
            Func::Ln => "ln",
            Func::Abs => "abs",
            Func::Sign => "sign",
            Func::Floor => "floor",
            Func::Ceil => "ceil",
            Func::Erf => "erf",
        }
    }

    pub fn from_name(name: &str) -> Option<Func> {
        Some(match name {
            "arcsin" => Func::Asin,
            "arccos" => Func::Acos,
            "arctan" => Func::Atan,
            "log" => Func::Ln,
            "sgn" => Func::Sign,
            _ => return Func::ALL.into_iter().find(|f| f.name() == name),
        })
    }

    /// Real-valued evaluation; outside the real domain the result is NaN.
    pub fn apply(self, x: f64) -> f64 {
        match self {
            Func::Sin => x.sin(),
            Func::Cos => x.cos(),
            Func::Tan => x.tan(),
            Func::Sec => 1.0 / x.cos(),
            Func::Csc => 1.0 / x.sin(),
            Func::Cot => 1.0 / x.tan(),
            Func::Asin => x.asin(),
            Func::Acos => x.acos(),
            Func::Atan => x.atan(),
            Func::Sinh => x.sinh(),
            Func::Cosh => x.cosh(),
            Func::Tanh => x.tanh(),
            Func::Exp => x.exp(),
            Func::Ln => {
                if x > 0.0 {
                    x.ln()
                } else {
                    f64::NAN
                }
            }
            Func::Abs => x.abs(),
            Func::Sign => {
                if x > 0.0 {
                    1.0
                } else if x < 0.0 {
                    -1.0
                } else if x == 0.0 {
                    0.0
                } else {
                    f64::NAN
                }
            }
            Func::Floor => x.floor(),
            Func::Ceil => x.ceil(),
            Func::Erf => erf(x),
        }
    }

    /// Piecewise-constant functions jump at integers (floor/ceil) or zero (sign).
    pub fn is_step(self) -> bool {
        matches!(self, Func::Floor | Func::Ceil | Func::Sign)
    }
}

/// The error function, to about 1e-15 relative: a Taylor series near zero and a continued
/// fraction for erfc further out (both converge quickly in their halves).
pub fn erf(x: f64) -> f64 {
    if x.is_nan() {
        return f64::NAN;
    }
    let a = x.abs();
    if a < 2.5 {
        // erf x = 2/√π Σ (−1)ⁿ x^(2n+1) / (n! (2n+1))
        let mut term = a;
        let mut sum = a;
        let x2 = a * a;
        for n in 1..200 {
            term *= -x2 / n as f64;
            let t = term / (2 * n + 1) as f64;
            sum += t;
            if t.abs() < 1e-17 * sum.abs() {
                break;
            }
        }
        return (2.0 / std::f64::consts::PI.sqrt() * sum).copysign(x);
    }
    if a > 6.0 {
        return 1.0f64.copysign(x);
    }
    // erfc a = e^(−a²)/√π · 1/(a + (1/2)/(a + 1/(a + (3/2)/(a + 2/(a + …))))), evaluated backwards.
    let mut f = a;
    for k in (1..120).rev() {
        f = a + (k as f64 / 2.0) / f;
    }
    let erfc = (-a * a).exp() / std::f64::consts::PI.sqrt() / f;
    (1.0 - erfc).copysign(x)
}

#[derive(Clone, Debug, PartialEq)]
pub enum Expr {
    Rat(Q),
    Float(f64),
    Const(Constant),
    Var(String),
    Add(Vec<Expr>),
    Mul(Vec<Expr>),
    Pow(Box<Expr>, Box<Expr>),
    Func(Func, Box<Expr>),
}

impl Expr {
    pub fn int(n: i128) -> Expr {
        Expr::Rat(Q::int(n))
    }
    pub fn zero() -> Expr {
        Expr::Rat(Q::ZERO)
    }
    pub fn one() -> Expr {
        Expr::Rat(Q::ONE)
    }
    pub fn var(name: &str) -> Expr {
        Expr::Var(name.to_string())
    }
    pub fn pow(b: Expr, e: Expr) -> Expr {
        Expr::Pow(Box::new(b), Box::new(e))
    }
    pub fn func(f: Func, a: Expr) -> Expr {
        Expr::Func(f, Box::new(a))
    }
    pub fn negated(e: Expr) -> Expr {
        match e {
            Expr::Rat(q) => Expr::Rat(q.neg()),
            Expr::Float(v) => Expr::Float(-v),
            other => Expr::Mul(vec![Expr::Rat(Q::MINUS_ONE), other]),
        }
    }
    pub fn recip(e: Expr) -> Expr {
        Expr::pow(e, Expr::Rat(Q::MINUS_ONE))
    }
    pub fn sqrt(e: Expr) -> Expr {
        Expr::pow(e, Expr::Rat(Q::new(1, 2).expect("1/2")))
    }

    pub fn is_zero(&self) -> bool {
        matches!(self, Expr::Rat(q) if q.is_zero())
    }
    pub fn is_one(&self) -> bool {
        matches!(self, Expr::Rat(q) if q.is_one())
    }
    pub fn as_rat(&self) -> Option<Q> {
        match self {
            Expr::Rat(q) => Some(*q),
            _ => None,
        }
    }
    pub fn is_number(&self) -> bool {
        matches!(self, Expr::Rat(_) | Expr::Float(_))
    }

    pub fn depends_on(&self, var: &str) -> bool {
        match self {
            Expr::Var(v) => v == var,
            Expr::Rat(_) | Expr::Float(_) | Expr::Const(_) => false,
            Expr::Add(xs) | Expr::Mul(xs) => xs.iter().any(|x| x.depends_on(var)),
            Expr::Pow(b, e) => b.depends_on(var) || e.depends_on(var),
            Expr::Func(_, a) => a.depends_on(var),
        }
    }

    /// Free variables, sorted and deduplicated.
    pub fn variables(&self) -> Vec<String> {
        fn walk(e: &Expr, out: &mut Vec<String>) {
            match e {
                Expr::Var(v) => out.push(v.clone()),
                Expr::Rat(_) | Expr::Float(_) | Expr::Const(_) => {}
                Expr::Add(xs) | Expr::Mul(xs) => xs.iter().for_each(|x| walk(x, out)),
                Expr::Pow(b, x) => {
                    walk(b, out);
                    walk(x, out);
                }
                Expr::Func(_, a) => walk(a, out),
            }
        }
        let mut out = Vec::new();
        walk(self, &mut out);
        out.sort();
        out.dedup();
        out
    }

    pub fn contains_step(&self) -> bool {
        match self {
            Expr::Func(f, a) => f.is_step() || a.contains_step(),
            Expr::Add(xs) | Expr::Mul(xs) => xs.iter().any(Expr::contains_step),
            Expr::Pow(b, e) => b.contains_step() || e.contains_step(),
            _ => false,
        }
    }

    /// Replaces every occurrence of `var` with `value`.
    pub fn substitute(&self, var: &str, value: &Expr) -> Expr {
        match self {
            Expr::Var(v) if v == var => value.clone(),
            Expr::Add(xs) => Expr::Add(xs.iter().map(|x| x.substitute(var, value)).collect()),
            Expr::Mul(xs) => Expr::Mul(xs.iter().map(|x| x.substitute(var, value)).collect()),
            Expr::Pow(b, e) => Expr::pow(b.substitute(var, value), e.substitute(var, value)),
            Expr::Func(f, a) => Expr::func(*f, a.substitute(var, value)),
            other => other.clone(),
        }
    }

    pub fn node_count(&self) -> usize {
        1 + match self {
            Expr::Add(xs) | Expr::Mul(xs) => xs.iter().map(Expr::node_count).sum(),
            Expr::Pow(b, e) => b.node_count() + e.node_count(),
            Expr::Func(_, a) => a.node_count(),
            _ => 0,
        }
    }
}
