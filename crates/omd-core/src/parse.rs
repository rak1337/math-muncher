//! Parser for everyday notation: implicit multiplication (`2x`, `x sin x`, `(x+1)(x-1)`),
//! bare function arguments (`sin 2x`), function powers (`sin^2 x`), `|x|`, `√x`, `x²`
//! and Unicode operators. Unknown multi-letter words split into single-letter variables
//! after known names are matched greedily (`xy` → `x·y`, `xsin x` → `x·sin(x)`).

use crate::error::{Error, Result};
use crate::expr::{Constant, Expr, Func};
use crate::rational::Q;

pub const MAX_INPUT_CHARS: usize = 2000;
const MAX_DEPTH: usize = 160;

#[derive(Clone, Debug, PartialEq)]
enum Tok {
    Num(Expr),
    Var(String),
    Const(Constant),
    Func(Func),
    Sqrt,
    Plus,
    Minus,
    Star,
    Slash,
    Caret,
    Open,
    Close,
    Bar,
    End,
}

#[derive(Clone, Debug)]
struct Token {
    tok: Tok,
    span: (usize, usize),
}

fn lex(chars: &[char]) -> Result<Vec<Token>> {
    let mut out = Vec::new();
    let mut i = 0;
    let push = |out: &mut Vec<Token>, tok, s, e| out.push(Token { tok, span: (s, e) });
    while i < chars.len() {
        let c = chars[i];
        let start = i;
        match c {
            c if c.is_whitespace() => i += 1,
            '0'..='9' | '.' => {
                while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '.') {
                    i += 1;
                }
                let mut text: String = chars[start..i].iter().collect();
                let mut exp: i32 = 0;
                if i + 1 < chars.len()
                    && (chars[i] == 'E')
                    && (chars[i + 1].is_ascii_digit() || chars[i + 1] == '-')
                {
                    let mut j = i + 1;
                    if chars[j] == '-' {
                        j += 1;
                    }
                    let ds = j;
                    while j < chars.len() && chars[j].is_ascii_digit() {
                        j += 1;
                    }
                    if j > ds {
                        let t: String = chars[i + 1..j].iter().collect();
                        exp = t
                            .parse()
                            .map_err(|_| Error::parse("Exponent is too large", (start, j)))?;
                        i = j;
                    }
                }
                if text.matches('.').count() > 1 {
                    return Err(Error::parse(
                        "A number can contain only one decimal point",
                        (start, i),
                    ));
                }
                if text == "." {
                    return Err(Error::parse(
                        "Expected digits around the decimal point",
                        (start, i),
                    ));
                }
                if text.ends_with('.') {
                    text.pop();
                }
                let mut value = match Q::parse_decimal(&text) {
                    Some(q) => Expr::Rat(q),
                    None => Expr::Float(
                        text.parse::<f64>()
                            .map_err(|_| Error::parse("Invalid number", (start, i)))?,
                    ),
                };
                if exp != 0 {
                    value = match (&value, Q::int(10).pow_int(exp as i128)) {
                        (Expr::Rat(q), Some(p)) => q
                            .mul(p)
                            .map(Expr::Rat)
                            .unwrap_or(Expr::Float(q.to_f64() * 10f64.powi(exp))),
                        (Expr::Rat(q), None) if *q == Q::ZERO => Expr::Rat(Q::ZERO),
                        (Expr::Rat(q), None) => Expr::Float(q.to_f64() * 10f64.powi(exp)),
                        (Expr::Float(v), _) => Expr::Float(v * 10f64.powi(exp)),
                        _ => unreachable!(),
                    };
                }
                push(&mut out, Tok::Num(value), start, i);
            }
            'π' => {
                push(&mut out, Tok::Const(Constant::Pi), start, start + 1);
                i += 1;
            }
            'τ' => {
                push(&mut out, Tok::Num(Expr::int(2)), start, start + 1);
                push(&mut out, Tok::Star, start, start + 1);
                push(&mut out, Tok::Const(Constant::Pi), start, start + 1);
                i += 1;
            }
            c if c.is_alphabetic() => {
                while i < chars.len() && chars[i].is_alphabetic() {
                    i += 1;
                }
                let word: String = chars[start..i].iter().collect();
                let mut pos = 0;
                let wchars: Vec<char> = word.chars().collect();
                while pos < wchars.len() {
                    let rest: String = wchars[pos..].iter().collect();
                    let s = start + pos;
                    // Longest known function name first, then constants, then one letter.
                    let mut best: Option<(usize, Tok)> = None;
                    for name in [
                        "arcsin", "arccos", "arctan", "floor", "asin", "acos", "atan", "sinh",
                        "cosh", "tanh", "sqrt", "ceil", "sign", "sin", "cos", "tan", "sec", "csc",
                        "cot", "exp", "log", "abs", "sgn", "erf", "ln",
                    ] {
                        if rest.starts_with(name)
                            && best.as_ref().is_none_or(|(l, _)| name.len() > *l)
                        {
                            let tok = if name == "sqrt" {
                                Tok::Sqrt
                            } else {
                                Tok::Func(Func::from_name(name).expect("known name"))
                            };
                            best = Some((name.len(), tok));
                        }
                    }
                    if best.is_none() {
                        if rest.starts_with("tau") {
                            push(&mut out, Tok::Num(Expr::int(2)), s, s + 3);
                            push(&mut out, Tok::Star, s, s + 3);
                            best = Some((3, Tok::Const(Constant::Pi)));
                        } else if rest.starts_with("pi") {
                            best = Some((2, Tok::Const(Constant::Pi)));
                        } else if rest.starts_with('e') {
                            best = Some((1, Tok::Const(Constant::E)));
                        }
                    }
                    let (len, tok) = best.unwrap_or_else(|| (1, Tok::Var(wchars[pos].to_string())));
                    push(&mut out, tok, s, s + len);
                    pos += len;
                }
                // Subscripted single-letter variable: x_1, a_n.
                if i < chars.len() && chars[i] == '_' {
                    let Some(Token {
                        tok: Tok::Var(name),
                        span,
                    }) = out.last_mut()
                    else {
                        return Err(Error::parse(
                            "A subscript must follow a single-letter variable",
                            (i, i + 1),
                        ));
                    };
                    let mut j = i + 1;
                    while j < chars.len() && chars[j].is_alphanumeric() {
                        j += 1;
                    }
                    if j == i + 1 {
                        return Err(Error::parse("Expected a subscript after _", (i, i + 1)));
                    }
                    name.push('_');
                    name.extend(&chars[i + 1..j]);
                    span.1 = j;
                    i = j;
                }
            }
            '²' | '³' => {
                push(&mut out, Tok::Caret, start, start + 1);
                push(
                    &mut out,
                    Tok::Num(Expr::int(if c == '²' { 2 } else { 3 })),
                    start,
                    start + 1,
                );
                i += 1;
            }
            _ => {
                let tok = match c {
                    '+' => Tok::Plus,
                    '-' | '−' | '–' => Tok::Minus,
                    '*' | '·' | '×' | '⋅' => Tok::Star,
                    '/' | '÷' => Tok::Slash,
                    '^' => Tok::Caret,
                    '(' | '[' | '{' => Tok::Open,
                    ')' | ']' | '}' => Tok::Close,
                    '|' => Tok::Bar,
                    '√' => Tok::Sqrt,
                    '=' => {
                        return Err(Error::parse(
                            "Enter an expression, not an equation",
                            (start, start + 1),
                        ));
                    }
                    ',' => {
                        return Err(Error::parse(
                            "Functions take one argument",
                            (start, start + 1),
                        ));
                    }
                    _ => {
                        return Err(Error::parse(
                            format!("Unexpected character “{c}”"),
                            (start, start + 1),
                        ));
                    }
                };
                push(&mut out, tok, start, start + 1);
                i += 1;
            }
        }
    }
    out.push(Token {
        tok: Tok::End,
        span: (chars.len(), chars.len()),
    });
    Ok(out)
}

struct Parser {
    toks: Vec<Token>,
    pos: usize,
    depth: usize,
    abs_depth: usize,
}

impl Parser {
    fn peek(&self) -> &Token {
        &self.toks[self.pos]
    }
    fn next(&mut self) -> Token {
        let t = self.toks[self.pos].clone();
        if self.pos + 1 < self.toks.len() {
            self.pos += 1;
        }
        t
    }
    fn enter(&mut self) -> Result<()> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(Error::parse(
                "Expression is nested too deeply",
                self.peek().span,
            ));
        }
        Ok(())
    }

    fn starts_primary(&self) -> bool {
        match self.peek().tok {
            Tok::Var(_) | Tok::Const(_) | Tok::Func(_) | Tok::Sqrt | Tok::Open | Tok::Num(_) => {
                true
            }
            Tok::Bar => self.abs_depth == 0,
            _ => false,
        }
    }

    fn expr(&mut self, min_bp: u8, bare: bool) -> Result<Expr> {
        self.enter()?;
        let mut lhs = self.prefix()?;
        loop {
            let t = self.peek().clone();
            let (lbp, rbp) = match t.tok {
                Tok::Plus | Tok::Minus => (10, 11),
                Tok::Star | Tok::Slash => (20, 21),
                Tok::Caret => (31, 30),
                _ if self.starts_primary() => (20, 21),
                _ => break,
            };
            if lbp < min_bp {
                break;
            }
            let explicit = matches!(t.tok, Tok::Plus | Tok::Minus | Tok::Star | Tok::Slash);
            if bare && (explicit || matches!(t.tok, Tok::Func(_) | Tok::Sqrt)) {
                break;
            }
            if let Tok::Num(_) = t.tok {
                return Err(Error::parse(
                    "Write an operator before this number (2x, not x2)",
                    t.span,
                ));
            }
            if matches!(
                t.tok,
                Tok::Plus | Tok::Minus | Tok::Star | Tok::Slash | Tok::Caret
            ) {
                self.next();
            }
            let rhs = self.expr(rbp, bare && t.tok == Tok::Caret)?;
            lhs = match t.tok {
                Tok::Plus => Expr::Add(vec![lhs, rhs]),
                Tok::Minus => Expr::Add(vec![lhs, Expr::negated(rhs)]),
                Tok::Slash => Expr::Mul(vec![lhs, Expr::recip(rhs)]),
                Tok::Caret => Expr::pow(lhs, rhs),
                _ => Expr::Mul(vec![lhs, rhs]),
            };
        }
        self.depth -= 1;
        Ok(lhs)
    }

    fn prefix(&mut self) -> Result<Expr> {
        let t = self.next();
        Ok(match t.tok {
            Tok::Num(v) => v,
            Tok::Var(name) => Expr::Var(name),
            Tok::Const(c) => Expr::Const(c),
            Tok::Minus => Expr::negated(self.expr(25, false)?),
            Tok::Plus => self.expr(25, false)?,
            Tok::Sqrt => {
                let arg = if self.peek().tok == Tok::Open {
                    self.group()?
                } else {
                    self.expr(25, true)?
                };
                Expr::sqrt(arg)
            }
            Tok::Open => {
                self.pos -= 1;
                self.group()?
            }
            Tok::Bar => {
                self.abs_depth += 1;
                let inner = self.expr(0, false)?;
                self.abs_depth -= 1;
                let close = self.next();
                if close.tok != Tok::Bar {
                    return Err(Error::parse("Missing closing |", close.span));
                }
                Expr::func(Func::Abs, inner)
            }
            Tok::Func(f) => {
                let mut power = None;
                if self.peek().tok == Tok::Caret {
                    self.next();
                    let p = self.peek().clone();
                    let exponent = match p.tok {
                        Tok::Num(_) | Tok::Open => self.prefix()?,
                        Tok::Minus => {
                            return Err(Error::parse(
                                format!(
                                    "Write a{0}(x) for the inverse, or ({0} x)^-1 for the reciprocal",
                                    f.name()
                                ),
                                p.span,
                            ));
                        }
                        _ => return Err(Error::parse("Expected a number after ^", p.span)),
                    };
                    power = Some(exponent);
                }
                let arg = match self.peek().tok {
                    Tok::Open => self.group()?,
                    Tok::End | Tok::Close | Tok::Plus | Tok::Star | Tok::Slash | Tok::Caret => {
                        return Err(Error::parse(
                            format!("{} needs an argument", f.name()),
                            self.peek().span,
                        ));
                    }
                    _ => self.expr(20, true)?,
                };
                let applied = Expr::func(f, arg);
                match power {
                    Some(p) => Expr::pow(applied, p),
                    None => applied,
                }
            }
            Tok::End => return Err(Error::parse("Expression ended early", t.span)),
            Tok::Close => return Err(Error::parse("Unmatched closing bracket", t.span)),
            Tok::Star | Tok::Slash | Tok::Caret => {
                return Err(Error::parse(
                    "Expected a value before this operator",
                    t.span,
                ));
            }
        })
    }

    fn group(&mut self) -> Result<Expr> {
        let open = self.next();
        debug_assert_eq!(open.tok, Tok::Open);
        let saved = self.abs_depth;
        self.abs_depth = 0;
        let inner = self.expr(0, false)?;
        self.abs_depth = saved;
        let close = self.next();
        if close.tok != Tok::Close {
            return Err(Error::parse(
                "Missing closing bracket",
                (open.span.0, close.span.1),
            ));
        }
        Ok(inner)
    }
}

/// Parses `text` into an unsimplified expression tree that mirrors what was typed.
pub fn parse(text: &str) -> Result<Expr> {
    let chars: Vec<char> = text.chars().collect();
    if chars.len() > MAX_INPUT_CHARS {
        return Err(Error::parse(
            format!("Expressions are limited to {MAX_INPUT_CHARS} characters"),
            (MAX_INPUT_CHARS, chars.len()),
        ));
    }
    let toks = lex(&chars)?;
    if toks.len() == 1 {
        return Err(Error::parse("Enter an expression", (0, chars.len())));
    }
    let mut p = Parser {
        toks,
        pos: 0,
        depth: 0,
        abs_depth: 0,
    };
    let e = p.expr(0, false)?;
    let t = p.peek();
    if t.tok != Tok::End {
        let msg = match t.tok {
            Tok::Close => "Unmatched closing bracket",
            Tok::Bar => "Unmatched |",
            _ => "Unexpected input",
        };
        return Err(Error::parse(msg, t.span));
    }
    Ok(e)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::print::to_text;
    use crate::simplify::simplify;

    fn s(text: &str) -> String {
        to_text(&simplify(&parse(text).unwrap()))
    }

    #[test]
    fn implicit_multiplication_and_precedence() {
        assert_eq!(s("2x"), "2x");
        assert_eq!(s("xy"), "x*y");
        assert_eq!(s("-x^2"), "-x^2");
        assert_eq!(s("2^3^2"), "512");
        assert_eq!(s("1/2x"), "x/2");
        assert_eq!(s("(x+1)(x-1)"), "(x + 1)*(x - 1)");
        assert_eq!(s("sin 2x"), "sin(2x)");
        assert_eq!(s("sin x cos x"), "cos(x)*sin(x)");
        assert_eq!(s("sin^2 x"), "sin(x)^2");
        assert_eq!(s("x sin x"), "x*sin(x)");
        assert_eq!(s("√x"), "sqrt(x)");
        assert_eq!(s("|x - 1| + x²"), "x^2 + abs(x - 1)");
        assert_eq!(s("2|x|"), "2abs(x)");
        assert_eq!(s("a_1 x"), "a_1*x");
        assert_eq!(s("1.5E3"), "1500");
    }

    #[test]
    fn errors_carry_spans() {
        let e = parse("x + (2").unwrap_err();
        assert_eq!(e.span, Some((4, 6)));
        assert_eq!(parse("x2").unwrap_err().span, Some((1, 2)));
        assert!(parse("sin^-1 x").unwrap_err().message.contains("asin"));
        assert!(parse("y = x").is_err());
        assert!(parse(&"(".repeat(500)).is_err());
        assert!(parse("").is_err());
    }

    #[test]
    fn zero_with_a_huge_exponent_is_zero() {
        assert_eq!(s("0E400"), "0");
        assert_eq!(s("0.0E999 + 1"), "1");
    }
}
