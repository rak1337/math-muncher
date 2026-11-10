//! Real-valued evaluation. Expressions compile to a small stack program with variables
//! resolved to slots, so sampling and quadrature avoid tree walks and name lookups.
//! Outside the real domain results are NaN: `sqrt(-1)`, `ln(0)`, `(-8)^(1/2)`.
//! Odd roots of negatives are real: `(-8)^(1/3) = -2`.

use crate::error::{Error, Result};
use crate::expr::{Expr, Func};

#[derive(Clone, Debug)]
enum Op {
    Push(f64),
    Load(usize),
    Add(usize),
    Mul(usize),
    Powi(i32),
    /// `x^(p/q)` with odd `q`: real odd root, then integer power.
    OddRoot(i32, u32),
    Pow,
    Call(Func),
}

#[derive(Clone, Debug)]
pub struct Program {
    ops: Vec<Op>,
    slots: Vec<String>,
    stack: usize,
}

impl Program {
    /// Compiles `e`; every free variable must be listed in `slots`.
    pub fn compile(e: &Expr, slots: &[String]) -> Result<Program> {
        let mut ops = Vec::new();
        let mut depth = 0usize;
        let mut max = 0usize;
        emit(e, slots, &mut ops, &mut depth, &mut max)?;
        Ok(Program {
            ops,
            slots: slots.to_vec(),
            stack: max.max(1),
        })
    }

    pub fn slots(&self) -> &[String] {
        &self.slots
    }

    pub fn slot(&self, name: &str) -> Option<usize> {
        self.slots.iter().position(|s| s == name)
    }

    pub fn eval(&self, values: &[f64]) -> f64 {
        let mut st: Vec<f64> = Vec::with_capacity(self.stack);
        for op in &self.ops {
            match *op {
                Op::Push(v) => st.push(v),
                Op::Load(i) => st.push(values[i]),
                Op::Add(n) => {
                    let at = st.len() - n;
                    let s: f64 = st[at..].iter().sum();
                    st.truncate(at);
                    st.push(s);
                }
                Op::Mul(n) => {
                    let at = st.len() - n;
                    let p: f64 = st[at..].iter().product();
                    st.truncate(at);
                    st.push(p);
                }
                Op::Powi(k) => {
                    let b = st.pop().expect("stack");
                    st.push(if b == 0.0 && k < 0 {
                        f64::NAN
                    } else {
                        b.powi(k)
                    });
                }
                Op::OddRoot(p, q) => {
                    let b = st.pop().expect("stack");
                    let r = if b < 0.0 {
                        -(-b).powf(1.0 / q as f64)
                    } else {
                        b.powf(1.0 / q as f64)
                    };
                    st.push(if r == 0.0 && p < 0 {
                        f64::NAN
                    } else {
                        r.powi(p)
                    });
                }
                Op::Pow => {
                    let e = st.pop().expect("stack");
                    let b = st.pop().expect("stack");
                    st.push(if (b < 0.0 && e.fract() != 0.0) || (b == 0.0 && e < 0.0) {
                        f64::NAN
                    } else {
                        b.powf(e)
                    });
                }
                Op::Call(f) => {
                    let a = st.pop().expect("stack");
                    st.push(f.apply(a));
                }
            }
        }
        st.pop().unwrap_or(f64::NAN)
    }

    /// Evaluates with every slot fixed except `slot`, which takes `x`.
    pub fn eval_at(&self, values: &mut [f64], slot: usize, x: f64) -> f64 {
        values[slot] = x;
        self.eval(values)
    }
}

fn emit(
    e: &Expr,
    slots: &[String],
    ops: &mut Vec<Op>,
    depth: &mut usize,
    max: &mut usize,
) -> Result<()> {
    let mut push = |ops: &mut Vec<Op>, op: Op, depth: &mut usize| {
        ops.push(op);
        *depth += 1;
        *max = (*max).max(*depth);
    };
    match e {
        Expr::Rat(q) => push(ops, Op::Push(q.to_f64()), depth),
        Expr::Float(v) => push(ops, Op::Push(*v), depth),
        Expr::Const(c) => push(ops, Op::Push(c.value()), depth),
        Expr::Var(v) => {
            let i = slots
                .iter()
                .position(|s| s == v)
                .ok_or_else(|| Error::invalid(format!("No value for {v}")))?;
            push(ops, Op::Load(i), depth);
        }
        Expr::Add(xs) | Expr::Mul(xs) => {
            for x in xs {
                emit(x, slots, ops, depth, max)?;
            }
            ops.push(if matches!(e, Expr::Add(_)) {
                Op::Add(xs.len())
            } else {
                Op::Mul(xs.len())
            });
            *depth -= xs.len() - 1;
        }
        Expr::Pow(b, x) => {
            emit(b, slots, ops, depth, max)?;
            match x.as_rat() {
                Some(q) if q.is_int() && q.numer().abs() <= i32::MAX as i128 => {
                    ops.push(Op::Powi(q.numer() as i32))
                }
                Some(q)
                    if q.denom() % 2 == 1
                        && q.denom() <= u32::MAX as i128
                        && q.numer().abs() <= i32::MAX as i128 =>
                {
                    ops.push(Op::OddRoot(q.numer() as i32, q.denom() as u32))
                }
                _ => {
                    emit(x, slots, ops, depth, max)?;
                    ops.push(Op::Pow);
                    *depth -= 1;
                }
            }
        }
        Expr::Func(f, a) => {
            emit(a, slots, ops, depth, max)?;
            ops.push(Op::Call(*f));
        }
    }
    Ok(())
}

/// Convenience: evaluates `e` with named values.
pub fn eval(e: &Expr, values: &[(String, f64)]) -> Result<f64> {
    let slots: Vec<String> = values.iter().map(|(n, _)| n.clone()).collect();
    let nums: Vec<f64> = values.iter().map(|(_, v)| *v).collect();
    Ok(Program::compile(&crate::simplify::simplify(e), &slots)?.eval(&nums))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;

    fn at(src: &str, x: f64) -> f64 {
        eval(&parse(src).unwrap(), &[("x".into(), x)]).unwrap()
    }

    #[test]
    fn real_domain() {
        assert_eq!(at("x^(1/3)", -8.0), -2.0);
        assert!(at("sqrt(x)", -1.0).is_nan());
        assert!(at("ln(x)", 0.0).is_nan());
        assert!(at("1/x", 0.0).is_nan());
        assert!(at("x^(1/2)", -4.0).is_nan());
        assert!((at("x sin x + e^x", 1.0) - (1f64.sin() + std::f64::consts::E)).abs() < 1e-12);
        assert!(eval(&parse("a x").unwrap(), &[("x".into(), 1.0)]).is_err());
    }
}
