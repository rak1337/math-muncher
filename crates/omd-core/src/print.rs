//! Printers. Layout decisions (signs, fractions, grouping) are made once in [`L`];
//! the text, LaTeX and MathML backends only choose glyphs. Text output re-parses to
//! the same expression.

use crate::expr::{Constant, Expr, Func};
use crate::rational::Q;

#[derive(Clone, Debug)]
enum L {
    Num(String),
    Ident(String),
    Const(Constant),
    Neg(Box<L>),
    /// Terms with the operator that precedes each one after the first (`+` or `-`).
    Sum(Vec<(bool, L)>),
    Product(Vec<L>),
    Frac(Box<L>, Box<L>),
    Sup(Box<L>, Box<L>),
    Sqrt(Box<L>),
    Paren(Box<L>),
    Call(Func, Box<L>),
}

fn num_text(v: f64) -> String {
    if v.is_nan() {
        return "NaN".into();
    }
    if v.is_infinite() {
        return if v > 0.0 { "∞".into() } else { "-∞".into() };
    }
    let a = v.abs();
    if a != 0.0 && !(1e-6..1e15).contains(&a) {
        format!("{v:e}").replace('e', "E")
    } else {
        format!("{v}")
    }
}

fn is_negative(e: &Expr) -> bool {
    match e {
        Expr::Rat(q) => q.is_negative(),
        Expr::Float(v) => *v < 0.0,
        Expr::Mul(fs) => fs.first().is_some_and(is_negative),
        _ => false,
    }
}

fn negate(e: &Expr) -> Expr {
    match e {
        Expr::Rat(q) => Expr::Rat(q.neg()),
        Expr::Float(v) => Expr::Float(-v),
        Expr::Mul(fs) => {
            let mut fs = fs.clone();
            fs[0] = negate(&fs[0]);
            if fs[0].is_one() && fs.len() > 1 {
                fs.remove(0);
            }
            if fs.len() == 1 {
                fs.pop().expect("one")
            } else {
                Expr::Mul(fs)
            }
        }
        other => other.clone(),
    }
}

fn layout(e: &Expr) -> L {
    match e {
        Expr::Rat(q) => rat(*q),
        Expr::Float(v) if *v < 0.0 => L::Neg(Box::new(L::Num(num_text(-v)))),
        Expr::Float(v) => L::Num(num_text(*v)),
        Expr::Const(c) => L::Const(*c),
        Expr::Var(v) => L::Ident(v.clone()),
        Expr::Add(ts) => {
            let mut out = Vec::with_capacity(ts.len());
            for (i, t) in ts.iter().enumerate() {
                if i > 0 && is_negative(t) {
                    out.push((false, layout(&negate(t))));
                } else {
                    out.push((true, layout(t)));
                }
            }
            L::Sum(out)
        }
        Expr::Mul(fs) => product(fs),
        Expr::Pow(b, x) => {
            if x.as_rat().is_some_and(|q| q.is_negative()) {
                return product(std::slice::from_ref(e));
            }
            if x.as_rat() == Q::new(1, 2) {
                return L::Sqrt(Box::new(layout(b)));
            }
            let base = match &**b {
                Expr::Pow(_, k) if k.as_rat() == Q::new(1, 2) => layout(b),
                Expr::Add(_) | Expr::Mul(_) | Expr::Pow(..) => L::Paren(Box::new(layout(b))),
                Expr::Rat(q) if !q.is_int() || q.is_negative() => L::Paren(Box::new(layout(b))),
                Expr::Float(v) if *v < 0.0 => L::Paren(Box::new(layout(b))),
                _ => layout(b),
            };
            L::Sup(Box::new(base), Box::new(layout(x)))
        }
        Expr::Func(f, a) => L::Call(*f, Box::new(layout(a))),
    }
}

fn rat(q: Q) -> L {
    let body = if q.is_int() {
        L::Num(q.numer().abs().to_string())
    } else {
        L::Frac(
            Box::new(L::Num(q.numer().abs().to_string())),
            Box::new(L::Num(q.denom().to_string())),
        )
    };
    if q.is_negative() {
        L::Neg(Box::new(body))
    } else {
        body
    }
}

fn factor(e: &Expr) -> L {
    match e {
        Expr::Add(_) => L::Paren(Box::new(layout(e))),
        _ => match layout(e) {
            // A sign inside a product must stay visible: 2·(−3), never "2-3".
            l @ (L::Neg(_) | L::Sum(_)) => L::Paren(Box::new(l)),
            l => l,
        },
    }
}

/// True when the printed form begins with a digit, so juxtaposing it after another
/// factor would merge two numbers ("3" then "42").
fn starts_with_digit(l: &L) -> bool {
    match l {
        L::Num(_) => true,
        L::Frac(a, _) | L::Sup(a, _) => starts_with_digit(a),
        L::Product(fs) => fs.first().is_some_and(starts_with_digit),
        _ => false,
    }
}

fn product(fs: &[Expr]) -> L {
    // Unsimplified input can nest products, (3·4)·2; show them as one row.
    let mut flat = Vec::with_capacity(fs.len());
    for (i, f) in fs.iter().enumerate() {
        match f {
            Expr::Mul(inner) if i > 0 || !inner.first().is_some_and(is_negative) => {
                flat.extend(inner.iter().cloned())
            }
            other => flat.push(other.clone()),
        }
    }
    let fs = &flat[..];
    let mut negative = false;
    let mut num = Vec::new();
    let mut den = Vec::new();
    // A number after the first factor means the product is unsimplified input, so it
    // prints left to right as written: 1/2·4, not 4/2.
    if fs
        .iter()
        .skip(1)
        .any(|f| matches!(f, Expr::Rat(_) | Expr::Float(_)))
    {
        return as_written(fs);
    }
    for (i, f) in fs.iter().enumerate() {
        match f {
            Expr::Rat(q) if i == 0 => {
                negative = q.is_negative();
                if q.numer().abs() != 1 {
                    num.push(L::Num(q.numer().abs().to_string()));
                }
                if q.denom() != 1 {
                    den.push(L::Num(q.denom().to_string()));
                }
            }
            Expr::Float(v) if i == 0 => {
                negative = *v < 0.0;
                num.push(L::Num(num_text(v.abs())));
            }
            Expr::Pow(b, x) if x.as_rat().is_some_and(|q| q.is_negative()) => {
                let k = x.as_rat().expect("rat").neg();
                den.push(if k.is_one() {
                    factor(b)
                } else {
                    layout(&Expr::pow((**b).clone(), Expr::Rat(k)))
                });
            }
            other => num.push(factor(other)),
        }
    }
    let group = |mut v: Vec<L>| {
        if v.len() == 1 {
            v.pop().expect("one")
        } else {
            L::Product(v)
        }
    };
    if num.is_empty() {
        num.push(L::Num("1".into()));
    }
    let body = if den.is_empty() {
        group(num)
    } else {
        L::Frac(Box::new(group(num)), Box::new(group(den)))
    };
    if negative {
        L::Neg(Box::new(body))
    } else {
        body
    }
}

fn reciprocal(f: &Expr) -> Option<Expr> {
    match f {
        Expr::Pow(b, x) if x.as_rat().is_some_and(|q| q.is_negative()) => {
            let k = x.as_rat().expect("rat").neg();
            Some(if k.is_one() {
                (**b).clone()
            } else {
                Expr::pow((**b).clone(), Expr::Rat(k))
            })
        }
        _ => None,
    }
}

fn as_written(fs: &[Expr]) -> L {
    let mut row: Vec<L> = Vec::with_capacity(fs.len());
    for f in fs {
        match (reciprocal(f), row.pop()) {
            (Some(d), Some(last)) => row.push(L::Frac(Box::new(last), Box::new(factor(&d)))),
            (Some(d), None) => {
                row.push(L::Frac(Box::new(L::Num("1".into())), Box::new(factor(&d))))
            }
            (None, last) => {
                let first = last.is_none();
                row.extend(last);
                row.push(match f {
                    Expr::Rat(q) if first => rat(*q),
                    Expr::Rat(q) if !q.is_int() || q.is_negative() => L::Paren(Box::new(rat(*q))),
                    _ => factor(f),
                });
            }
        }
    }
    if row.len() == 1 {
        row.pop().expect("one")
    } else {
        L::Product(row)
    }
}

// ---------- text ----------

fn text_atomic(l: &L) -> bool {
    matches!(
        l,
        L::Num(_) | L::Ident(_) | L::Const(_) | L::Call(..) | L::Paren(_) | L::Sqrt(_) | L::Sup(..)
    )
}

fn text(l: &L, out: &mut String) {
    match l {
        L::Num(s) => out.push_str(s),
        L::Ident(s) => out.push_str(s),
        L::Const(Constant::Pi) => out.push_str("pi"),
        L::Const(Constant::E) => out.push('e'),
        L::Neg(x) => {
            out.push('-');
            text(x, out);
        }
        L::Sum(ts) => {
            for (i, (plus, t)) in ts.iter().enumerate() {
                if i > 0 {
                    out.push_str(if *plus { " + " } else { " - " });
                }
                text(t, out);
            }
        }
        L::Product(fs) => {
            for (i, f) in fs.iter().enumerate() {
                if i > 0 {
                    let juxtapose = matches!(fs[i - 1], L::Num(_)) && !starts_with_digit(f);
                    if !juxtapose {
                        out.push('*');
                    }
                }
                text(f, out);
            }
        }
        L::Frac(a, b) => {
            let wrap_a = matches!(**a, L::Sum(_) | L::Neg(_));
            group_text(a, wrap_a, out);
            out.push('/');
            group_text(b, !text_atomic(b), out);
        }
        L::Sup(b, x) => {
            text(b, out);
            out.push('^');
            group_text(
                x,
                !matches!(**x, L::Num(_) | L::Ident(_) | L::Const(_)),
                out,
            );
        }
        L::Sqrt(x) => {
            out.push_str("sqrt(");
            text(x, out);
            out.push(')');
        }
        L::Paren(x) => group_text(x, true, out),
        L::Call(f, x) => {
            out.push_str(f.name());
            out.push('(');
            text(x, out);
            out.push(')');
        }
    }
}

fn group_text(l: &L, wrap: bool, out: &mut String) {
    if wrap {
        out.push('(');
    }
    text(l, out);
    if wrap {
        out.push(')');
    }
}

// ---------- LaTeX ----------

fn latex_ident(s: &str, out: &mut String) {
    let (base, sub) = s.split_once('_').map_or((s, None), |(b, s)| (b, Some(s)));
    let greek = [
        ('α', "\\alpha"),
        ('β', "\\beta"),
        ('γ', "\\gamma"),
        ('δ', "\\delta"),
        ('θ', "\\theta"),
        ('λ', "\\lambda"),
        ('μ', "\\mu"),
        ('σ', "\\sigma"),
        ('φ', "\\varphi"),
        ('ω', "\\omega"),
    ];
    match greek
        .iter()
        .find(|(c, _)| base.starts_with(*c) && base.chars().count() == 1)
    {
        Some((_, name)) => {
            out.push_str(name);
            out.push(' ');
        }
        None => out.push_str(base),
    }
    if let Some(sub) = sub {
        out.push_str("_{");
        out.push_str(sub);
        out.push('}');
    }
}

fn latex(l: &L, out: &mut String) {
    match l {
        L::Num(s) => out.push_str(&s.replace("∞", "\\infty")),
        L::Ident(s) => latex_ident(s, out),
        L::Const(Constant::Pi) => out.push_str("\\pi "),
        L::Const(Constant::E) => out.push('e'),
        L::Neg(x) => {
            out.push('-');
            latex(x, out);
        }
        L::Sum(ts) => {
            for (i, (plus, t)) in ts.iter().enumerate() {
                if i > 0 {
                    out.push_str(if *plus { " + " } else { " - " });
                }
                latex(t, out);
            }
        }
        L::Product(fs) => {
            for (i, f) in fs.iter().enumerate() {
                if i > 0 {
                    if starts_with_digit(f) {
                        out.push_str(" \\times ");
                    } else if !matches!(fs[i - 1], L::Num(_)) {
                        out.push_str("\\,");
                    }
                }
                latex(f, out);
            }
        }
        L::Frac(a, b) => {
            out.push_str("\\frac{");
            latex(a, out);
            out.push_str("}{");
            latex(b, out);
            out.push('}');
        }
        L::Sup(b, x) => {
            latex(b, out);
            out.push_str("^{");
            latex(x, out);
            out.push('}');
        }
        L::Sqrt(x) => {
            out.push_str("\\sqrt{");
            latex(x, out);
            out.push('}');
        }
        L::Paren(x) => {
            out.push_str("\\left(");
            latex(x, out);
            out.push_str("\\right)");
        }
        L::Call(f, x) => {
            let (open, close) = match f {
                Func::Abs => ("\\left|", "\\right|"),
                Func::Floor => ("\\left\\lfloor ", "\\right\\rfloor "),
                Func::Ceil => ("\\left\\lceil ", "\\right\\rceil "),
                Func::Sin
                | Func::Cos
                | Func::Tan
                | Func::Sec
                | Func::Csc
                | Func::Cot
                | Func::Sinh
                | Func::Cosh
                | Func::Tanh
                | Func::Exp
                | Func::Ln => {
                    out.push('\\');
                    out.push_str(f.name());
                    ("\\left(", "\\right)")
                }
                Func::Asin | Func::Acos | Func::Atan => {
                    out.push_str("\\arc");
                    out.push_str(&f.name()[1..]);
                    ("\\left(", "\\right)")
                }
                Func::Erf => {
                    out.push_str("\\operatorname{erf}");
                    ("\\left(", "\\right)")
                }
                Func::Sign => {
                    out.push_str("\\operatorname{sign}");
                    ("\\left(", "\\right)")
                }
            };
            out.push_str(open);
            latex(x, out);
            out.push_str(close);
        }
    }
}

// ---------- MathML ----------

fn escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn mo(s: &str, out: &mut String) {
    out.push_str("<mo>");
    out.push_str(s);
    out.push_str("</mo>");
}

fn mathml(l: &L, out: &mut String) {
    match l {
        L::Num(s) => {
            out.push_str("<mn>");
            out.push_str(&escape(s));
            out.push_str("</mn>");
        }
        L::Ident(s) => match s.split_once('_') {
            Some((b, sub)) => {
                out.push_str(&format!(
                    "<msub><mi>{}</mi><mn>{}</mn></msub>",
                    escape(b),
                    escape(sub)
                ));
            }
            None => out.push_str(&format!("<mi>{}</mi>", escape(s))),
        },
        L::Const(Constant::Pi) => out.push_str("<mi>π</mi>"),
        L::Const(Constant::E) => out.push_str("<mi>e</mi>"),
        L::Neg(x) => {
            out.push_str("<mrow>");
            mo("−", out);
            mathml(x, out);
            out.push_str("</mrow>");
        }
        L::Sum(ts) => {
            out.push_str("<mrow>");
            for (i, (plus, t)) in ts.iter().enumerate() {
                if i > 0 {
                    mo(if *plus { "+" } else { "−" }, out);
                }
                mathml(t, out);
            }
            out.push_str("</mrow>");
        }
        L::Product(fs) => {
            out.push_str("<mrow>");
            for (i, f) in fs.iter().enumerate() {
                if i > 0 {
                    let explicit = starts_with_digit(f);
                    mo(if explicit { "×" } else { "&#x2062;" }, out);
                }
                mathml(f, out);
            }
            out.push_str("</mrow>");
        }
        L::Frac(a, b) => {
            out.push_str("<mfrac>");
            mathml(a, out);
            mathml(b, out);
            out.push_str("</mfrac>");
        }
        L::Sup(b, x) => {
            out.push_str("<msup>");
            mathml(b, out);
            mathml(x, out);
            out.push_str("</msup>");
        }
        L::Sqrt(x) => {
            out.push_str("<msqrt>");
            mathml(x, out);
            out.push_str("</msqrt>");
        }
        L::Paren(x) => {
            out.push_str("<mrow>");
            mo("(", out);
            mathml(x, out);
            mo(")", out);
            out.push_str("</mrow>");
        }
        L::Call(f, x) => {
            out.push_str("<mrow>");
            let (open, close) = match f {
                Func::Abs => ("|", "|"),
                Func::Floor => ("⌊", "⌋"),
                Func::Ceil => ("⌈", "⌉"),
                _ => {
                    out.push_str(&format!("<mi>{}</mi>", f.name()));
                    mo("&#x2061;", out);
                    ("(", ")")
                }
            };
            mo(open, out);
            mathml(x, out);
            mo(close, out);
            out.push_str("</mrow>");
        }
    }
}

pub fn to_text(e: &Expr) -> String {
    let mut s = String::new();
    text(&layout(e), &mut s);
    s
}

pub fn to_latex(e: &Expr) -> String {
    let mut s = String::new();
    latex(&layout(e), &mut s);
    s.trim_end().to_string()
}

/// Presentation MathML for the contents of a `<math>` element (the element itself is omitted).
pub fn to_mathml(e: &Expr) -> String {
    let mut s = String::new();
    mathml(&layout(e), &mut s);
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;
    use crate::simplify::simplify;

    #[test]
    fn text_round_trips() {
        for src in [
            "x^2 - 3x + 1/2",
            "(x + 1)/(2x)",
            "-sin(x)^2",
            "e^(-x^2/2)",
            "sqrt(x)/x^3",
            "2^(1/3)*abs(x - 1)",
            "3*4 - 12/4",
        ] {
            let once = simplify(&parse(src).unwrap());
            let again = simplify(&parse(&to_text(&once)).unwrap());
            assert_eq!(once, again, "{src} → {}", to_text(&once));
        }
    }

    #[test]
    fn raw_layout_keeps_what_was_typed() {
        assert_eq!(to_text(&parse("3*4 - 12/4").unwrap()), "3*4 - 12/4");
        assert_eq!(to_text(&parse("1/2*4").unwrap()), "1/2*4");
        assert_eq!(to_text(&parse("x/2").unwrap()), "x/2");
        assert_eq!(
            to_latex(&parse("1/2 + x^2").unwrap()),
            "\\frac{1}{2} + x^{2}"
        );
        assert!(to_mathml(&parse("sqrt(x)").unwrap()).starts_with("<msqrt>"));
    }
}
