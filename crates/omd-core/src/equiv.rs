//! Equivalence of two expressions, reported with the strength of the evidence:
//! an algebraic identity, a numerical counterexample (decisive), or agreement at
//! sampled points (evidence, not proof).

use crate::error::Result;
use crate::eval::Program;
use crate::expr::Expr;
use crate::random::Rng;
use crate::simplify::{expand, simplify};

#[derive(Clone, Debug, PartialEq)]
pub enum Verdict {
    /// `expand(a − b)` simplifies to zero: identical on their common domain.
    Identical,
    /// The values differ at this point.
    Different {
        at: Vec<(String, f64)>,
        a: f64,
        b: f64,
    },
    /// No difference was found at `points` sampled points.
    AgreesNumerically { points: usize },
    /// Too few points where both sides are defined to say anything.
    Inconclusive,
}

pub fn equivalent(a: &Expr, b: &Expr) -> Result<Verdict> {
    let diff = Expr::Add(vec![a.clone(), Expr::negated(b.clone())]);
    let symbolic = expand(&diff).unwrap_or_else(|_| simplify(&diff));
    if symbolic.is_zero() {
        return Ok(Verdict::Identical);
    }
    let mut vars = a.variables();
    vars.extend(b.variables());
    vars.sort();
    vars.dedup();
    let pa = Program::compile(&simplify(a), &vars)?;
    let pb = Program::compile(&simplify(b), &vars)?;
    let mut rng = Rng::new(0x5eed_cafe);
    let mut agree = 0;
    let mut values = vec![0.0; vars.len()];
    for attempt in 0..96 {
        let spread = if attempt < 48 { 3.0 } else { 12.0 };
        for v in values.iter_mut() {
            *v = rng.range(-spread, spread);
        }
        let (fa, fb) = (pa.eval(&values), pb.eval(&values));
        if !(fa.is_finite() && fb.is_finite()) {
            continue;
        }
        let scale = 1.0 + fa.abs().max(fb.abs());
        if (fa - fb).abs() > 1e-8 * scale {
            let at = vars.iter().cloned().zip(values.iter().copied()).collect();
            return Ok(Verdict::Different { at, a: fa, b: fb });
        }
        agree += 1;
        if agree >= 24 {
            break;
        }
    }
    Ok(if agree >= 8 {
        Verdict::AgreesNumerically { points: agree }
    } else {
        Verdict::Inconclusive
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;

    fn v(a: &str, b: &str) -> Verdict {
        equivalent(&parse(a).unwrap(), &parse(b).unwrap()).unwrap()
    }

    #[test]
    fn verdicts() {
        assert_eq!(v("(x+1)^2", "x^2 + 2x + 1"), Verdict::Identical);
        assert!(matches!(
            v("sin(x)^2 + cos(x)^2", "1"),
            Verdict::AgreesNumerically { .. }
        ));
        assert!(matches!(v("(x+1)^2", "x^2 + 1"), Verdict::Different { .. }));
        assert!(matches!(
            v("sqrt(x - 100)", "sqrt(x - 100) + 1"),
            Verdict::Inconclusive | Verdict::Different { .. }
        ));
    }
}
