//! JSON handlers for the exploration ops: the complex plane, fields and level curves,
//! parametric curves, differential equations, series, fractals, polytopes, matrices,
//! number theory and chance. Each validates and bounds its input, then calls a pure module.

use crate::calculus::{derivative, round_sig};
use crate::chance::{self, Dist};
use crate::complex::{self, C, CProgram};
use crate::equiv::equivalent;
use crate::error::{Error, Result};
use crate::eval::Program;
use crate::expr::Expr;
use crate::field;
use crate::fractal;
use crate::json::Json;
use crate::linalg;
use crate::number;
use crate::ode::{self, Stop};
use crate::parse::parse;
use crate::polytope::{self, Family};
use crate::print::to_text;
use crate::protocol::{
    bind, env, expr, formatted, integral_of, num, num_or, valid_var, var, verdict_json,
};
use crate::ramanujan;
use crate::rational::Q;
use crate::series::{self, Coeff, Rule};
use crate::simplify::simplify;
use std::f64::consts::TAU;

// ---------- fields ----------

pub(crate) fn count(req: &Json, key: &str, default: usize, lo: usize, hi: usize) -> Result<usize> {
    let v = num_or(req, key, default as f64)?;
    if v.fract() != 0.0 || v < lo as f64 || v > hi as f64 {
        return Err(Error::invalid(format!(
            "\"{key}\" must be a whole number from {lo} to {hi}"
        )));
    }
    Ok(v as usize)
}

pub(crate) fn pair(req: &Json, key: &str) -> Result<(f64, f64)> {
    match req.get(key) {
        Some(Json::Arr(v)) if v.len() == 2 => match (v[0].as_f64(), v[1].as_f64()) {
            (Some(a), Some(b)) if a.is_finite() && b.is_finite() => Ok((a, b)),
            _ => Err(Error::invalid(format!("\"{key}\" must be two numbers"))),
        },
        _ => Err(Error::invalid(format!("\"{key}\" must be two numbers"))),
    }
}

fn interval(req: &Json, key: &str) -> Result<(f64, f64)> {
    let (a, b) = pair(req, key)?;
    if a >= b {
        return Err(Error::invalid(format!("\"{key}\" must be increasing")));
    }
    Ok((a, b))
}

fn numbers(req: &Json, key: &str, max: usize) -> Result<Vec<f64>> {
    match req.get(key) {
        Some(Json::Arr(v)) if v.len() <= max => v
            .iter()
            .map(|x| {
                x.as_f64()
                    .filter(|x| x.is_finite())
                    .ok_or_else(|| Error::invalid(format!("\"{key}\" must hold numbers")))
            })
            .collect(),
        Some(Json::Arr(_)) => Err(Error::budget(format!(
            "\"{key}\" holds at most {max} numbers"
        ))),
        _ => Err(Error::invalid(format!(
            "\"{key}\" must be an array of numbers"
        ))),
    }
}

fn texts(req: &Json, key: &str, max: usize) -> Result<Vec<String>> {
    match req.get(key) {
        Some(Json::Arr(v)) if !v.is_empty() && v.len() <= max => v
            .iter()
            .map(|x| {
                x.as_str()
                    .map(String::from)
                    .ok_or_else(|| Error::invalid(format!("\"{key}\" must hold strings")))
            })
            .collect(),
        _ => Err(Error::invalid(format!(
            "\"{key}\" must be 1 to {max} strings"
        ))),
    }
}

fn names(req: &Json, key: &str, default: &[&str], max: usize) -> Result<Vec<String>> {
    let vs = match req.get(key) {
        None | Some(Json::Null) => default.iter().map(|s| s.to_string()).collect(),
        Some(_) => texts(req, key, max)?,
    };
    for (i, v) in vs.iter().enumerate() {
        if !valid_var(v) || vs[..i].contains(v) {
            return Err(Error::invalid(format!(
                "\"{key}\" must be distinct variable names"
            )));
        }
    }
    Ok(vs)
}

fn seed(req: &Json) -> Result<u64> {
    let s = num_or(req, "seed", 1.0)?;
    if s.fract() != 0.0 || !(0.0..9.0e15).contains(&s) {
        return Err(Error::invalid("\"seed\" must be a whole number"));
    }
    Ok(s as u64)
}

pub(crate) fn rounded(xs: impl IntoIterator<Item = f64>, digits: i32) -> Json {
    Json::Arr(
        xs.into_iter()
            .map(|v| Json::Num(round_sig(v, digits)))
            .collect(),
    )
}

/// Compiles several expressions over `vars` (slots first) with `env` after them.
/// A parse error in the k-th expression names it in the message and keeps the span.
fn programs(
    srcs: &[String],
    vars: &[String],
    env: &[(String, f64)],
) -> Result<(Vec<Program>, Vec<f64>)> {
    let mut slots = vars.to_vec();
    let mut values = vec![0.0; vars.len()];
    for (k, v) in env {
        if !slots.contains(k) {
            slots.push(k.clone());
            values.push(*v);
        }
    }
    let mut out = Vec::new();
    for (i, src) in srcs.iter().enumerate() {
        let e = simplify(&parse(src).map_err(|mut e| {
            if srcs.len() > 1 {
                e.message = format!("{} (expression {})", e.message, i + 1);
            }
            e
        })?);
        let missing: Vec<String> = e
            .variables()
            .into_iter()
            .filter(|v| !slots.contains(v))
            .collect();
        if !missing.is_empty() {
            return Err(Error::invalid(format!(
                "Give a value for {}",
                missing.join(", ")
            )));
        }
        out.push(Program::compile(&e, &slots)?);
    }
    Ok((out, values))
}

fn exprs_field(req: &Json, max: usize) -> Result<Vec<String>> {
    match req.get("exprs") {
        Some(_) => texts(req, "exprs", max),
        None => Ok(vec![
            req.get("expr")
                .and_then(Json::as_str)
                .ok_or_else(|| Error::invalid("Missing \"expr\" (a string)"))?
                .to_string(),
        ]),
    }
}

/// `grid`: up to three functions of two variables on a rectangle.
pub fn grid(req: &Json) -> Result<Json> {
    let srcs = exprs_field(req, 3)?;
    let vars = names(req, "vars", &["x", "y"], 2)?;
    if vars.len() != 2 {
        return Err(Error::invalid("\"vars\" must name two variables"));
    }
    let (x, y) = (interval(req, "x")?, interval(req, "y")?);
    let nx = count(req, "nx", 64, 2, 400)?;
    let ny = count(req, "ny", 64, 2, 400)?;
    if nx * ny * srcs.len() > 120_000 {
        return Err(Error::budget("A grid holds at most 120000 values"));
    }
    let (progs, mut vals) = programs(&srcs, &vars, &env(req)?)?;
    let fields = progs
        .iter()
        .map(|p| {
            let mut out = Vec::with_capacity(nx * ny);
            let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
            for j in 0..ny {
                vals[1] = y.0 + (y.1 - y.0) * j as f64 / (ny - 1) as f64;
                for i in 0..nx {
                    vals[0] = x.0 + (x.1 - x.0) * i as f64 / (nx - 1) as f64;
                    let v = p.eval(&vals);
                    if v.is_finite() {
                        lo = lo.min(v);
                        hi = hi.max(v);
                    }
                    out.push(v);
                }
            }
            Json::obj()
                .set("values", rounded(out, 6))
                .set("min", lo.is_finite().then_some(lo))
                .set("max", hi.is_finite().then_some(hi))
                .build()
        })
        .collect::<Vec<_>>();
    Ok(Json::obj()
        .set("fields", fields)
        .set("nx", nx)
        .set("ny", ny)
        .set("evidence", "sampled")
        .build())
}

/// Splits `lhs = rhs` into `lhs − rhs`, keeping parse spans relative to the whole input.
fn equation(src: &str) -> Result<Expr> {
    let Some(at) = src.find('=') else {
        return parse(src);
    };
    let shift = src[..at].chars().count() + 1;
    let lhs = parse(&src[..at])?;
    let rhs = parse(&src[at + 1..]).map_err(|mut e| {
        e.span = e.span.map(|(a, b)| (a + shift, b + shift));
        e
    })?;
    Ok(Expr::Add(vec![lhs, Expr::negated(rhs)]))
}

/// `contour`: level curves of f(x, y), or the curve `lhs = rhs`.
pub fn contour(req: &Json) -> Result<Json> {
    let src = req
        .get("expr")
        .and_then(Json::as_str)
        .ok_or_else(|| Error::invalid("Missing \"expr\" (a string)"))?;
    let e = simplify(&equation(src)?);
    let vars = names(req, "vars", &["x", "y"], 2)?;
    if vars.len() != 2 {
        return Err(Error::invalid("\"vars\" must name two variables"));
    }
    let (x, y) = (interval(req, "x")?, interval(req, "y")?);
    let nx = count(req, "nx", 160, 2, 400)?;
    let ny = count(req, "ny", 160, 2, 400)?;
    let levels = match req.get("levels") {
        None | Some(Json::Null) => vec![0.0],
        Some(_) => numbers(req, "levels", 32)?,
    };
    let (progs, mut vals) = programs(&[to_text(&e)], &vars, &env(req)?)
        .or_else(|_| programs_from(&e, &vars, &env(req)?))?;
    let p = &progs[0];
    let mut grid = Vec::with_capacity(nx * ny);
    for j in 0..ny {
        vals[1] = y.0 + (y.1 - y.0) * j as f64 / (ny - 1) as f64;
        for i in 0..nx {
            vals[0] = x.0 + (x.1 - x.0) * i as f64 / (nx - 1) as f64;
            grid.push(p.eval(&vals));
        }
    }
    let mut total = 0;
    let out = levels
        .iter()
        .map(|&l| {
            let segs = field::marching_squares(&grid, nx, ny, x, y, l);
            total += segs.len();
            Json::obj()
                .set("level", l)
                .set("segments", rounded(segs.into_iter().flatten(), 6))
                .build()
        })
        .collect::<Vec<_>>();
    Ok(Json::obj()
        .set("levels", out)
        .set("segments", total)
        .set("expr", formatted(&e))
        .set("evidence", "sampled")
        .build())
}

fn programs_from(
    e: &Expr,
    vars: &[String],
    env: &[(String, f64)],
) -> Result<(Vec<Program>, Vec<f64>)> {
    let mut slots = vars.to_vec();
    let mut values = vec![0.0; vars.len()];
    for (k, v) in env {
        if !slots.contains(k) {
            slots.push(k.clone());
            values.push(*v);
        }
    }
    let missing: Vec<String> = e
        .variables()
        .into_iter()
        .filter(|v| !slots.contains(v))
        .collect();
    if !missing.is_empty() {
        return Err(Error::invalid(format!(
            "Give a value for {}",
            missing.join(", ")
        )));
    }
    Ok((vec![Program::compile(e, &slots)?], values))
}

/// `parametric`: several functions of one parameter sampled uniformly.
pub fn parametric(req: &Json) -> Result<Json> {
    let srcs = exprs_field(req, 8)?;
    let t = match req.get("var") {
        None | Some(Json::Null) => "t".to_string(),
        _ => var(req)?,
    };
    let (from, to) = (num(req, "from")?, num(req, "to")?);
    let n = count(req, "samples", 800, 2, 4000)?;
    let (progs, mut vals) = programs(&srcs, &[t], &env(req)?)?;
    let values = progs
        .iter()
        .map(|p| {
            rounded(
                (0..n).map(|k| {
                    vals[0] = from + (to - from) * k as f64 / (n - 1) as f64;
                    p.eval(&vals)
                }),
                7,
            )
        })
        .collect::<Vec<_>>();
    Ok(Json::obj()
        .set("values", values)
        .set("samples", n)
        .set("evidence", "sampled")
        .build())
}

// ---------- differential equations ----------

/// `ode`: x′ = f(t, x) for up to 8 states, one or many initial conditions.
pub fn ode(req: &Json) -> Result<Json> {
    let vars = names(req, "vars", &["x", "y"], 8)?;
    let rates = texts(req, "rates", 8)?;
    if rates.len() != vars.len() {
        return Err(Error::invalid("Give one rate per variable"));
    }
    let time = match req.get("time") {
        // A state may itself be called t; the time then needs no name.
        None | Some(Json::Null) if vars.iter().any(|v| v == "t") => "#t".to_string(),
        None | Some(Json::Null) => "t".to_string(),
        Some(Json::Str(s)) if valid_var(s) && !vars.contains(s) => s.clone(),
        _ => return Err(Error::invalid("\"time\" must be a variable name")),
    };
    let initials: Vec<Vec<f64>> = match req.get("initial") {
        Some(Json::Arr(v)) if v.iter().all(|x| matches!(x, Json::Arr(_))) => {
            if v.is_empty() || v.len() > 256 {
                return Err(Error::budget("Give 1 to 256 initial states"));
            }
            v.iter()
                .map(|x| numbers(&Json::obj().set("initial", x.clone()).build(), "initial", 8))
                .collect::<Result<_>>()?
        }
        _ => vec![numbers(req, "initial", 8)?],
    };
    if initials.iter().any(|x| x.len() != vars.len()) {
        return Err(Error::invalid(
            "Each initial state needs one value per variable",
        ));
    }
    let t0 = num_or(req, "t0", 0.0)?;
    let dt = num(req, "dt")?;
    if dt == 0.0 || dt.abs() > 10.0 {
        return Err(Error::invalid("\"dt\" must be non-zero and at most 10"));
    }
    let steps = count(req, "steps", 1000, 1, 50_000)?;
    let every = count(req, "every", 1, 1, 50_000)?;
    let records = (steps / every + 2) * vars.len() * initials.len();
    if records > 240_000 || steps * initials.len() > 400_000 {
        return Err(Error::budget(
            "Too much output: raise \"every\" or use fewer steps or states",
        ));
    }
    let mut slots = vec![time];
    slots.extend(vars.iter().cloned());
    let (rates, values) = programs(&rates, &slots, &env(req)?)?;
    let sys = ode::System {
        rates,
        params: values[slots.len()..].to_vec(),
    };
    let runs = initials
        .iter()
        .map(|x0| {
            let r = sys.run(x0, t0, dt, steps, every);
            Json::obj()
                .set("times", rounded(r.times, 8))
                .set("states", rounded(r.states.into_iter().flatten(), 7))
                .set("steps", r.steps)
                .set(
                    "stop",
                    match r.stop {
                        Stop::Done => "done",
                        Stop::NonFinite => "undefined",
                        Stop::Blowup => "blowup",
                    },
                )
                .build()
        })
        .collect::<Vec<_>>();
    Ok(Json::obj()
        .set("runs", runs)
        .set("method", "rk4")
        .set("evidence", "numerical")
        .build())
}

// ---------- series ----------

pub(crate) fn rational_of(v: f64) -> Option<Q> {
    Q::parse_decimal(&format!("{v}"))
}

/// Every float in `e` rounded to 8 significant digits.
fn trimmed(e: Expr) -> Expr {
    match e {
        Expr::Float(x) => Expr::Float(round_sig(x, 8)),
        Expr::Add(v) => Expr::Add(v.into_iter().map(trimmed).collect()),
        Expr::Mul(v) => Expr::Mul(v.into_iter().map(trimmed).collect()),
        Expr::Pow(a, b) => Expr::Pow(Box::new(trimmed(*a)), Box::new(trimmed(*b))),
        Expr::Func(f, a) => Expr::Func(f, Box::new(trimmed(*a))),
        e => e,
    }
}

/// `taylor`: Taylor polynomial of f about `at`, optionally with sampled partial sums.
pub fn taylor(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let environment = env(req)?;
    let at = num_or(req, "at", 0.0)?;
    let order = count(req, "order", 6, 0, series::MAX_TAYLOR_ORDER as usize)? as u32;
    let centre = rational_of(at).map(Expr::Rat).unwrap_or(Expr::Float(at));
    // Parameters are substituted exactly when they are rationals, so coefficients stay exact.
    let mut fixed = e.clone();
    for (k, x) in &environment {
        if *k != v
            && let Some(q) = rational_of(*x)
        {
            fixed = fixed.substitute(k, &Expr::Rat(q));
        }
    }
    let fixed = simplify(&fixed);
    let t = series::taylor(&fixed, &v, &centre, order, |d| {
        let b = bind(d, &v, &environment)?;
        let mut vals = b.values.clone();
        Ok(b.program.eval_at(&mut vals, b.slot, at))
    })?;
    let exact = t.coeffs.iter().all(|c| matches!(c, Coeff::Exact(_)));
    let shift = if at == 0.0 {
        Expr::var(&v)
    } else {
        Expr::Add(vec![Expr::var(&v), Expr::negated(centre.clone())])
    };
    let terms: Vec<Expr> = t
        .coeffs
        .iter()
        .enumerate()
        .filter(|(_, c)| c.value() != 0.0)
        .map(|(k, c)| {
            let c = match c {
                Coeff::Exact(q) => Expr::Rat(*q),
                Coeff::Numerical(x) => Expr::Float(round_sig(*x, 8)),
            };
            Expr::Mul(vec![c, Expr::pow(shift.clone(), Expr::int(k as i128))])
        })
        .collect();
    // Simplifying multiplies out the linear term and adds float constants together, which brings
    // back digits the coefficients were rounded to drop.
    let polynomial = trimmed(simplify(&if terms.is_empty() {
        Expr::zero()
    } else {
        Expr::Add(terms)
    }));
    let values: Vec<f64> = t.coeffs.iter().map(Coeff::value).collect();
    let mut out = Json::obj()
        .set(
            "coefficients",
            t.coeffs
                .iter()
                .map(|c| {
                    Json::obj()
                        .set("value", c.value())
                        .set(
                            "exact",
                            match c {
                                Coeff::Exact(q) => Json::Str(q.to_string()),
                                Coeff::Numerical(_) => Json::Null,
                            },
                        )
                        .build()
                })
                .collect::<Vec<_>>(),
        )
        .set("polynomial", formatted(&polynomial))
        .set("order", values.len().saturating_sub(1))
        .set("truncated", t.truncated)
        .set("evidence", if exact { "exact" } else { "numerical" });
    if req.get("from").is_some() {
        let (from, to) = (num(req, "from")?, num(req, "to")?);
        let n = count(req, "samples", 400, 2, 2000)?;
        let partials = (0..values.len())
            .map(|k| {
                rounded(
                    (0..n).map(|j| {
                        let x = from + (to - from) * j as f64 / (n - 1) as f64;
                        series::poly(&values[..=k], at, x)
                    }),
                    7,
                )
            })
            .collect::<Vec<_>>();
        out = out
            .set("partials", partials)
            .set("samples", n)
            .set("partialsEvidence", "sampled");
    }
    Ok(out.build())
}

/// `fourier`: a function's series on one period, or a closed curve's epicycles.
pub fn fourier(req: &Json) -> Result<Json> {
    match req.get("mode").and_then(Json::as_str).unwrap_or("series") {
        "series" => {
            let e = simplify(&expr(req, "expr")?);
            let v = var(req)?;
            let b = bind(&e, &v, &env(req)?)?;
            let (from, to) = (num(req, "from")?, num(req, "to")?);
            if from >= to {
                return Err(Error::invalid("\"from\" must be less than \"to\""));
            }
            let terms = count(req, "terms", 16, 1, 64)?;
            let n = count(req, "points", 2048, 64, 16_384)?;
            let f = series::fourier(&b.program, &b.values, b.slot, from, to, terms, n)?;
            let mut out = Json::obj()
                .set("a0", round_sig(f.a0, 10))
                .set("a", rounded(f.a.iter().copied(), 10))
                .set("b", rounded(f.b.iter().copied(), 10))
                .set("evaluations", f.evaluations)
                .set("evidence", "numerical");
            if let Some(Json::Arr(_)) = req.get("orders") {
                let orders = numbers(req, "orders", 12)?;
                let view = match req.get("view") {
                    Some(_) => interval(req, "view")?,
                    None => (from, to),
                };
                let s = count(req, "samples", 600, 2, 2000)?;
                let sums = orders
                    .iter()
                    .map(|&k| {
                        let k = k.clamp(0.0, terms as f64) as usize;
                        rounded(
                            (0..s).map(|j| {
                                let x = view.0 + (view.1 - view.0) * j as f64 / (s - 1) as f64;
                                series::fourier_sum(&f, k, to - from, x)
                            }),
                            7,
                        )
                    })
                    .collect::<Vec<_>>();
                out = out
                    .set("sums", sums)
                    .set("view", Json::Arr(vec![view.0.into(), view.1.into()]))
                    .set("samples", s);
            }
            Ok(out.build())
        }
        "curve" => {
            let points: Vec<(f64, f64)> = if req.get("points").is_some() {
                let flat = numbers(req, "points", 4096)?;
                if flat.len() < 8 || flat.len() % 2 != 0 {
                    return Err(Error::invalid("\"points\" must be at least 4 x, y pairs"));
                }
                flat.chunks(2).map(|c| (c[0], c[1])).collect()
            } else {
                let srcs = texts(req, "exprs", 2)?;
                if srcs.len() != 2 {
                    return Err(Error::invalid("\"exprs\" must be x(t) and y(t)"));
                }
                let t = match req.get("var") {
                    None | Some(Json::Null) => "t".to_string(),
                    _ => var(req)?,
                };
                let (from, to) = (num_or(req, "from", 0.0)?, num_or(req, "to", TAU)?);
                let n = count(req, "samples", 512, 4, 2048)?;
                let (progs, mut vals) = programs(&srcs, &[t], &env(req)?)?;
                let mut pts = Vec::with_capacity(n);
                for k in 0..n {
                    vals[0] = from + (to - from) * k as f64 / n as f64;
                    let (x, y) = (progs[0].eval(&vals), progs[1].eval(&vals));
                    if !x.is_finite() || !y.is_finite() {
                        return Err(Error::undefined(
                            "The curve is undefined somewhere on its path",
                        ));
                    }
                    pts.push((x, y));
                }
                pts
            };
            let keep = count(req, "keep", 200, 1, 2048)?;
            let ep = series::epicycles(&points, keep);
            Ok(Json::obj()
                .set(
                    "epicycles",
                    rounded(ep.iter().flat_map(|e| [e.freq as f64, e.re, e.im]), 8),
                )
                .set("points", points.len())
                .set("evidence", "numerical")
                .build())
        }
        _ => Err(Error::invalid("\"mode\" must be \"series\" or \"curve\"")),
    }
}

/// `riemann`: rectangles or trapezoids, their sum, and the integral they approach.
pub fn riemann(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let environment = env(req)?;
    let b = bind(&e, &v, &environment)?;
    let (from, to) = (num(req, "from")?, num(req, "to")?);
    if from == to {
        return Err(Error::invalid("\"from\" and \"to\" must differ"));
    }
    let n = count(req, "n", 8, 1, 2000)?;
    let rule = Rule::from_name(req.get("rule").and_then(Json::as_str).unwrap_or("mid"))
        .ok_or_else(|| Error::invalid("\"rule\" must be left, right, mid or trapezoid"))?;
    let (pieces, sum) = series::riemann(&b.program, &b.values, b.slot, from, to, n, rule)?;
    let integral = integral_of(&e, &v, &environment, from, to, 1e-10).ok();
    Ok(Json::obj()
        .set("pieces", rounded(pieces.into_iter().flatten(), 7))
        .set("sum", sum)
        .set("integral", integral)
        .set("evidence", "numerical")
        .build())
}

// ---------- complex plane ----------

fn complex_program(req: &Json) -> Result<(CProgram, Vec<C>, Expr)> {
    let e = simplify(&expr(req, "expr")?);
    let v = match req.get("var") {
        None | Some(Json::Null) => "z".to_string(),
        _ => var(req)?,
    };
    if v == "i" {
        return Err(Error::invalid(
            "\"i\" is the imaginary unit; pick another variable",
        ));
    }
    let environment = env(req)?;
    let mut slots = vec![v.clone()];
    let mut values = vec![C::real(0.0)];
    for (k, x) in environment {
        if k != v && k != "i" {
            slots.push(k);
            values.push(C::real(x));
        }
    }
    let missing: Vec<String> = e
        .variables()
        .into_iter()
        .filter(|x| x != "i" && !slots.contains(x))
        .collect();
    if !missing.is_empty() {
        return Err(Error::invalid(format!(
            "Give a value for {}",
            missing.join(", ")
        )));
    }
    Ok((CProgram::compile(&e, &slots)?, values, e))
}

fn point(req: &Json, key: &str, default: (f64, f64)) -> Result<(f64, f64)> {
    match req.get(key) {
        None | Some(Json::Null) => Ok(default),
        Some(_) => pair(req, key),
    }
}

fn span(req: &Json, default: f64) -> Result<f64> {
    let s = num_or(req, "span", default)?;
    if s <= 0.0 || s > 1e6 {
        return Err(Error::invalid("\"span\" must be positive"));
    }
    Ok(s)
}

/// `complex.grid`: f(z) on a square window, with zeros and poles located by winding.
pub fn complex_grid(req: &Json) -> Result<Json> {
    let (p, values, e) = complex_program(req)?;
    let c = point(req, "center", (0.0, 0.0))?;
    let s = span(req, 4.0)?;
    let w = count(req, "width", 160, 2, 400)?;
    let h = count(req, "height", 160, 2, 400)?;
    if w * h > 90_000 {
        return Err(Error::budget("A complex grid holds at most 90000 points"));
    }
    let g = complex::grid(&p, &values, C::new(c.0, c.1), s, w, h);
    let marks = |xs: &[(C, i32)]| {
        xs.iter()
            .map(|(z, k)| {
                Json::obj()
                    .set("re", round_sig(z.re, 6))
                    .set("im", round_sig(z.im, 6))
                    .set("order", *k as i64)
                    .build()
            })
            .collect::<Vec<_>>()
    };
    Ok(Json::obj()
        .set("re", rounded(g.re.iter().copied(), 5))
        .set("im", rounded(g.im.iter().copied(), 5))
        .set("width", w)
        .set("height", h)
        .set("zeros", marks(&g.zeros))
        .set("poles", marks(&g.poles))
        .set("expr", formatted(&e))
        .set("evidence", "sampled")
        .build())
}

/// `complex.contour`: ∮ f(z) dz around a circle, and the winding of f along it.
pub fn complex_contour(req: &Json) -> Result<Json> {
    let (p, values, _) = complex_program(req)?;
    let c = point(req, "center", (0.0, 0.0))?;
    let r = num(req, "radius")?;
    if r <= 0.0 {
        return Err(Error::invalid("\"radius\" must be positive"));
    }
    let n = count(req, "points", 1024, 16, 16_384)?;
    let k = complex::circle(&p, &values, C::new(c.0, c.1), r, n)?;
    // (1/2πi)∮ f dz = (im − i·re)/2π
    Ok(Json::obj()
        .set(
            "integral",
            Json::obj()
                .set("re", round_sig(k.integral.re, 10))
                .set("im", round_sig(k.integral.im, 10))
                .build(),
        )
        .set(
            "residueSum",
            Json::obj()
                .set("re", round_sig(k.integral.im / TAU, 10))
                .set("im", round_sig(-k.integral.re / TAU, 10))
                .build(),
        )
        .set("winding", k.winding as i64)
        .set("evaluations", k.evaluations)
        .set("evidence", "numerical")
        .build())
}

// ---------- fractals ----------

pub fn fractal(req: &Json) -> Result<Json> {
    let julia = match req
        .get("kind")
        .and_then(Json::as_str)
        .unwrap_or("mandelbrot")
    {
        "mandelbrot" => None,
        "julia" => Some(pair(req, "c")?),
        _ => return Err(Error::invalid("\"kind\" must be mandelbrot or julia")),
    };
    let power = count(req, "power", 2, 2, 8)? as u32;
    let center = point(req, "center", (-0.5, 0.0))?;
    let s = span(req, 3.0)?;
    let width = count(req, "width", 128, 2, 512)?;
    let height = count(req, "height", 128, 2, 512)?;
    if width * height > 65_536 {
        return Err(Error::budget("A fractal tile holds at most 65536 pixels"));
    }
    let max_iter = count(req, "iterations", 256, 1, 5000)? as u32;
    if (width * height) as u64 * max_iter as u64 > 120_000_000 {
        return Err(Error::budget(
            "Too much work: use fewer pixels or iterations",
        ));
    }
    let e = fractal::escape(&fractal::Frame {
        julia,
        power,
        center,
        span: s,
        width,
        height,
        max_iter,
    });
    let mut out = Json::obj()
        .set(
            "counts",
            Json::Arr(
                e.counts
                    .iter()
                    .map(|&v| Json::Num(((v as f64) * 100.0).round() / 100.0))
                    .collect(),
            ),
        )
        .set("width", width)
        .set("height", height)
        .set("inside", e.inside)
        .set("iterations", e.iterations as f64)
        .set("evidence", "sampled");
    if req.get("orbit").is_some() {
        let o = fractal::orbit(
            julia,
            power,
            pair(req, "orbit")?,
            max_iter.min(1000) as usize,
        );
        out = out.set("orbit", rounded(o.into_iter().flat_map(|(a, b)| [a, b]), 8));
    }
    Ok(out.build())
}

// ---------- polytopes ----------

pub fn polytope(req: &Json) -> Result<Json> {
    let family = Family::from_name(req.get("family").and_then(Json::as_str).unwrap_or("cube"))
        .ok_or_else(|| Error::invalid("\"family\" must be cube, simplex or cross"))?;
    let dim = count(req, "dim", 4, 2, polytope::MAX_DIM)?;
    let mut p = polytope::build(family, dim)?;
    let rotations = match req.get("rotation") {
        None | Some(Json::Null) => Vec::new(),
        Some(Json::Arr(rs)) if rs.len() <= 64 => rs
            .iter()
            .map(|r| match r {
                Json::Arr(v) if v.len() == 3 => match (v[0].as_f64(), v[1].as_f64(), v[2].as_f64())
                {
                    (Some(i), Some(j), Some(t))
                        if i.fract() == 0.0
                            && j.fract() == 0.0
                            && i >= 0.0
                            && j >= 0.0
                            && t.is_finite() =>
                    {
                        Ok((i as usize, j as usize, t))
                    }
                    _ => Err(Error::invalid("Each rotation is [axis, axis, angle]")),
                },
                _ => Err(Error::invalid("Each rotation is [axis, axis, angle]")),
            })
            .collect::<Result<_>>()?,
        _ => {
            return Err(Error::invalid(
                "\"rotation\" must be up to 64 [axis, axis, angle] triples",
            ));
        }
    };
    polytope::rotate(&mut p, &rotations);
    let f = polytope::f_vector(family, dim);
    let mut out = Json::obj()
        .set("dim", dim)
        .set("vertices", rounded(p.vertices.iter().flatten().copied(), 7))
        .set(
            "edges",
            Json::Arr(
                p.edges
                    .iter()
                    .flat_map(|&(a, b)| [a.into(), b.into()])
                    .collect(),
            ),
        )
        .set(
            "fVector",
            Json::Arr(f.iter().map(|&v| Json::Num(v as f64)).collect()),
        )
        .set("euler", polytope::euler(&f))
        .set("evidence", "exact");
    if req.get("slice").is_some() {
        let offset = num(req, "slice")?;
        let segs = polytope::slice(&p, offset);
        out = out
            .set(
                "slice",
                rounded(segs.iter().flat_map(|(a, b)| a.iter().chain(b).copied()), 7),
            )
            .set("sliceEvidence", "numerical");
    }
    Ok(out.build())
}

// ---------- matrices ----------

fn entry(v: &Json) -> Result<Q> {
    let bad = || Error::invalid("Entries must be numbers such as 2, -0.5 or 3/4");
    match v {
        Json::Num(x) if x.is_finite() => rational_of(*x).ok_or_else(bad),
        Json::Str(s) => {
            let s = s.trim();
            if let Some((a, b)) = s.split_once('/') {
                let (a, b) = (
                    Q::parse_decimal(a.trim()).ok_or_else(bad)?,
                    Q::parse_decimal(b.trim()).ok_or_else(bad)?,
                );
                a.div(b).ok_or_else(bad)
            } else {
                Q::parse_decimal(s).ok_or_else(bad)
            }
        }
        _ => Err(bad()),
    }
}

pub fn matrix(req: &Json) -> Result<Json> {
    let rows = match req.get("entries") {
        Some(Json::Arr(r)) => r,
        _ => return Err(Error::invalid("\"entries\" must be a 2×2 or 3×3 array")),
    };
    let n = rows.len();
    if !(2..=3).contains(&n) {
        return Err(Error::invalid("\"entries\" must be a 2×2 or 3×3 array"));
    }
    let a: Vec<Vec<Q>> = rows
        .iter()
        .map(|r| match r {
            Json::Arr(v) if v.len() == n => v.iter().map(entry).collect(),
            _ => Err(Error::invalid("\"entries\" must be square")),
        })
        .collect::<Result<_>>()?;
    let ex = linalg::exact(&a)
        .ok_or_else(|| Error::budget("The entries are too large for exact arithmetic"))?;
    let m: linalg::M = a
        .iter()
        .map(|r| r.iter().map(|q| q.to_f64()).collect())
        .collect();
    let cp: Vec<f64> = ex.charpoly.iter().map(|q| q.to_f64()).collect();
    let eig = linalg::roots(&cp);
    let q = |x: Q| {
        Json::obj()
            .set("value", x.to_f64())
            .set("text", x.to_string())
            .build()
    };
    let mut seen: Vec<f64> = Vec::new();
    let eigen = eig
        .iter()
        .map(|&(re, im)| {
            let vectors = if im == 0.0
                && !seen
                    .iter()
                    .any(|s| (s - re).abs() <= 1e-9 * s.abs().max(re.abs()))
            {
                seen.push(re);
                Json::Arr(
                    linalg::eigenvectors(&m, re)
                        .into_iter()
                        .map(|v| rounded(v, 9))
                        .collect(),
                )
            } else {
                Json::Null
            };
            Json::obj()
                .set("re", round_sig(re, 12))
                .set("im", round_sig(im, 12))
                .set("vectors", vectors)
                .build()
        })
        .collect::<Vec<_>>();
    Ok(Json::obj()
        .set("det", q(ex.det))
        .set("trace", q(ex.trace))
        .set("rank", ex.rank)
        .set(
            "inverse",
            ex.inverse.map(|inv| {
                Json::Arr(
                    inv.into_iter()
                        .map(|r| Json::Arr(r.into_iter().map(q).collect()))
                        .collect(),
                )
            }),
        )
        .set(
            "charpoly",
            Json::Arr(ex.charpoly.into_iter().map(q).collect()),
        )
        .set("eigen", eigen)
        .set("evidence", "exact")
        .set("eigenEvidence", "numerical")
        .build())
}

// ---------- number theory ----------

fn int(req: &Json, key: &str) -> Result<i128> {
    let bad = || Error::invalid(format!("\"{key}\" must be a whole number"));
    match req.get(key) {
        Some(Json::Num(x)) if x.fract() == 0.0 && x.abs() <= 9_007_199_254_740_992.0 => {
            Ok(*x as i128)
        }
        Some(Json::Str(s)) => {
            let t = s.trim();
            if t.len() > 30 {
                return Err(Error::budget(format!("\"{key}\" has too many digits")));
            }
            t.parse::<i128>().map_err(|_| bad())
        }
        _ => Err(bad()),
    }
}

fn big(n: i128) -> Json {
    if n.unsigned_abs() <= 9_007_199_254_740_992 {
        Json::Num(n as f64)
    } else {
        Json::Str(n.to_string())
    }
}

pub fn number(req: &Json) -> Result<Json> {
    let task = req
        .get("task")
        .and_then(Json::as_str)
        .ok_or_else(|| Error::invalid("Missing \"task\""))?;
    let limit = 1i128 << 62;
    let check = |v: i128, key: &str| {
        if v.abs() >= limit {
            Err(Error::budget(format!(
                "\"{key}\" must be below 2^62 in size"
            )))
        } else {
            Ok(v)
        }
    };
    let out = match task {
        "gcd" => {
            let (a, b) = (check(int(req, "a")?, "a")?, check(int(req, "b")?, "b")?);
            let steps = number::euclid(a, b);
            let (g, x, y) = number::bezout(a, b);
            Json::obj()
                .set("gcd", big(g))
                .set(
                    "lcm",
                    if g == 0 {
                        Json::Num(0.0)
                    } else {
                        big((a / g * b).abs())
                    },
                )
                .set("bezout", Json::Arr(vec![big(x), big(y)]))
                .set(
                    "steps",
                    steps
                        .iter()
                        .map(|&(a, q, b, r)| Json::Arr(vec![big(a), big(q), big(b), big(r)]))
                        .collect::<Vec<_>>(),
                )
        }
        "modinv" => {
            let (a, m) = (check(int(req, "a")?, "a")?, check(int(req, "m")?, "m")?);
            Json::obj().set("inverse", number::modinv(a, m).map(big))
        }
        "modpow" => {
            let (b, e, m) = (int(req, "base")?, int(req, "exp")?, int(req, "m")?);
            if b < 0 || e < 0 || m < 1 || b >= limit || e >= limit || m >= limit {
                return Err(Error::invalid("Use 0 ≤ base, exp < 2^62 and 1 ≤ m < 2^62"));
            }
            let (r, steps) = number::modpow(b as u64, e as u64, m as u64);
            Json::obj().set("value", big(r as i128)).set(
                "steps",
                Json::Arr(
                    steps
                        .iter()
                        .map(|&(bit, acc)| Json::Arr(vec![Json::Num(bit as f64), big(acc as i128)]))
                        .collect(),
                ),
            )
        }
        "crt" => {
            let rs = match (req.get("residues"), req.get("moduli")) {
                (Some(Json::Arr(r)), Some(Json::Arr(m)))
                    if r.len() == m.len() && !r.is_empty() && r.len() <= 8 =>
                {
                    r.iter()
                        .zip(m)
                        .map(|(r, m)| {
                            let w = Json::obj().set("r", r.clone()).set("m", m.clone()).build();
                            let m = int(&w, "m")?;
                            if !(1..1_000_000_000_000).contains(&m) {
                                return Err(Error::invalid("Moduli must be from 1 to 10^12"));
                            }
                            Ok((check(int(&w, "r")?, "residues")?, m))
                        })
                        .collect::<Result<Vec<_>>>()?
                }
                _ => {
                    return Err(Error::invalid(
                        "Give 1 to 8 \"residues\" and as many \"moduli\"",
                    ));
                }
            };
            match number::crt(&rs)? {
                Some((x, m)) => Json::obj().set("solution", big(x)).set("modulus", big(m)),
                None => Json::obj()
                    .set("solution", Json::Null)
                    .set("modulus", Json::Null),
            }
        }
        "factor" => {
            let n = int(req, "n")?;
            if n < 1 || n >= number::MAX_FACTOR as i128 {
                return Err(Error::invalid("Factor a whole number from 1 to 2^63 − 1"));
            }
            let f = number::factor(n as u64)?;
            Json::obj()
                .set(
                    "factors",
                    f.iter()
                        .map(|&(p, e)| Json::Arr(vec![big(p as i128), Json::Num(e as f64)]))
                        .collect::<Vec<_>>(),
                )
                .set("prime", f.len() == 1 && f[0].1 == 1)
        }
        "partitions" => {
            let n = int(req, "n")?;
            if !(0..=ramanujan::MAX_PARTITION_N as i128).contains(&n) {
                return Err(Error::invalid(format!(
                    "\"n\" must be from 0 to {}",
                    ramanujan::MAX_PARTITION_N
                )));
            }
            let n = n as usize;
            let p = ramanujan::partitions(n)?;
            let mut o = Json::obj()
                .set("counts", Json::Arr(p.iter().map(|&v| big(v)).collect()))
                .set(
                    "estimates",
                    rounded((0..=n).map(ramanujan::hardy_ramanujan), 8),
                )
                .set("estimateEvidence", "numerical");
            if n <= ramanujan::MAX_PARTITION_LIST {
                o = o.set(
                    "list",
                    ramanujan::partition_list(n)?
                        .into_iter()
                        .map(|l| Json::Arr(l.into_iter().map(|k| Json::Num(k as f64)).collect()))
                        .collect::<Vec<_>>(),
                );
            }
            o
        }
        "taxicab" => {
            let limit = int(req, "limit")?;
            if !(2..=ramanujan::MAX_TAXICAB as i128).contains(&limit) {
                return Err(Error::invalid(format!(
                    "\"limit\" must be from 2 to {}",
                    ramanujan::MAX_TAXICAB
                )));
            }
            let t = ramanujan::taxicab(limit as u64)?;
            Json::obj().set("total", t.len()).set(
                "numbers",
                t.into_iter()
                    .take(ramanujan::MAX_TAXICAB_LIST)
                    .map(|(n, ways)| {
                        Json::obj()
                            .set("n", n as f64)
                            .set(
                                "ways",
                                ways.into_iter()
                                    .map(|(a, b)| {
                                        Json::Arr(vec![Json::Num(a as f64), Json::Num(b as f64)])
                                    })
                                    .collect::<Vec<_>>(),
                            )
                            .build()
                    })
                    .collect::<Vec<_>>(),
            )
        }
        "ramanujan-pi" => {
            let terms = count(req, "terms", 6, 1, ramanujan::MAX_PI_TERMS)?;
            let places = count(req, "places", 100, 8, 120)?;
            let r = ramanujan::ramanujan_pi(terms, places)?;
            Json::obj().set(
                "partials",
                r.into_iter()
                    .map(|(digits, correct)| {
                        Json::obj()
                            .set("digits", digits)
                            .set("correct", correct)
                            .build()
                    })
                    .collect::<Vec<_>>(),
            )
        }
        "primes" => {
            let n = int(req, "limit")?;
            if !(2..=number::MAX_SIEVE as i128).contains(&n) {
                return Err(Error::invalid(format!(
                    "\"limit\" must be from 2 to {}",
                    number::MAX_SIEVE
                )));
            }
            let ps = number::sieve(n as usize);
            Json::obj().set("count", ps.len()).set(
                "primes",
                Json::Arr(ps.into_iter().map(|p| Json::Num(p as f64)).collect()),
            )
        }
        _ => {
            return Err(Error::invalid(
                "\"task\" must be gcd, modinv, modpow, crt, factor, primes, partitions, taxicab or ramanujan-pi",
            ));
        }
    };
    Ok(out.set("evidence", "exact").build())
}

// ---------- maps ----------

/// `iterate`: x ← f(x), from up to 16 starts; and, with `sweep`, the long-run values and the
/// Lyapunov exponent of f across a range of one parameter (a bifurcation diagram).
pub fn iterate(req: &Json) -> Result<Json> {
    let x = var(req)?;
    let src = req
        .get("expr")
        .and_then(Json::as_str)
        .ok_or_else(|| Error::invalid("Missing \"expr\" (a string)"))?;
    let f = simplify(&parse(src)?);
    let df = simplify(&derivative(&f, &x));
    let base_env = env(req)?;
    let steps = count(req, "steps", 100, 1, 2000)?;
    let starts = match req.get("starts") {
        None | Some(Json::Null) => Vec::new(),
        _ => numbers(req, "starts", 16)?,
    };
    let run = |prog: &Program, vals: &mut Vec<f64>, x0: f64, n: usize, out: &mut Vec<f64>| {
        let mut v = x0;
        out.push(v);
        for _ in 0..n {
            vals[0] = v;
            v = prog.eval(vals);
            if !v.is_finite() || v.abs() > 1e12 {
                out.push(f64::NAN);
                return;
            }
            out.push(v);
        }
    };
    let mut orbits = Vec::new();
    if !starts.is_empty() {
        let (prog, mut vals) = compiled(&f, std::slice::from_ref(&x), &base_env)?;
        for &x0 in &starts {
            let mut o = Vec::with_capacity(steps + 1);
            run(&prog, &mut vals, x0, steps, &mut o);
            orbits.push(rounded(o, 12));
        }
    }
    let mut out = Json::obj()
        .set("orbits", orbits)
        .set("map", formatted(&f))
        .set("slope", formatted(&df));
    if let Some(sw) = req.get("sweep").filter(|v| !matches!(v, Json::Null)) {
        let param = match sw.get("param").and_then(Json::as_str) {
            Some(p) if valid_var(p) && p != x => p.to_string(),
            _ => return Err(Error::invalid("\"sweep.param\" must be a parameter name")),
        };
        let (from, to) = (num(sw, "from")?, num(sw, "to")?);
        let n = count(sw, "count", 400, 2, 1200)?;
        let skip = count(sw, "skip", 300, 0, 2000)?;
        let keep = count(sw, "keep", 64, 1, 200)?;
        if n * (skip + keep) > 1_200_000 {
            return Err(Error::budget("The sweep needs too many evaluations"));
        }
        let x0 = num_or(sw, "start", 0.3)?;
        let mut env2: Vec<(String, f64)> = base_env
            .iter()
            .filter(|(k, _)| *k != param)
            .cloned()
            .collect();
        env2.push((param.clone(), from));
        let (p, mut pv) = compiled(&f, std::slice::from_ref(&x), &env2)?;
        let (dp, mut dv) = compiled(&df, std::slice::from_ref(&x), &env2)?;
        let slot = 1 + env2
            .iter()
            .filter(|(k, _)| *k != x)
            .position(|(k, _)| *k == param)
            .unwrap_or(0);
        let mut params = Vec::with_capacity(n);
        let mut points = Vec::with_capacity(n * keep);
        let mut lyap = Vec::with_capacity(n);
        for i in 0..n {
            let a = from + (to - from) * i as f64 / (n - 1) as f64;
            pv[slot] = a;
            dv[slot] = a;
            let mut v = x0;
            let mut ok = true;
            for _ in 0..skip {
                pv[0] = v;
                v = p.eval(&pv);
                if !v.is_finite() || v.abs() > 1e12 {
                    ok = false;
                    break;
                }
            }
            let mut sum = 0.0;
            for _ in 0..keep {
                if ok {
                    dv[0] = v;
                    sum += dp.eval(&dv).abs().max(1e-300).ln();
                    pv[0] = v;
                    v = p.eval(&pv);
                    if !v.is_finite() || v.abs() > 1e12 {
                        ok = false;
                    }
                }
                points.push(if ok { v } else { f64::NAN });
            }
            params.push(a);
            lyap.push(if ok { sum / keep as f64 } else { f64::NAN });
        }
        out = out.set(
            "sweep",
            Json::obj()
                .set("param", param)
                .set("params", rounded(params, 8))
                .set("keep", keep)
                .set("points", rounded(points, 6))
                .set("lyapunov", rounded(lyap, 5))
                .build(),
        );
    }
    Ok(out.set("evidence", "numerical").build())
}

// ---------- chance ----------

pub fn chance(req: &Json) -> Result<Json> {
    let s = seed(req)?;
    let out = match req
        .get("experiment")
        .and_then(Json::as_str)
        .unwrap_or("galton")
    {
        "galton" => {
            let rows = count(req, "rows", 12, 1, 40)? as u32;
            let balls = count(req, "balls", 500, 1, 5000)? as u32;
            let p = num_or(req, "p", 0.5)?;
            if !(0.0..=1.0).contains(&p) {
                return Err(Error::invalid("\"p\" must be between 0 and 1"));
            }
            let g = chance::galton(rows, balls, p, s);
            Json::obj()
                .set(
                    "paths",
                    Json::Arr(g.paths.iter().map(|&v| Json::Num(v as f64)).collect()),
                )
                .set(
                    "bins",
                    Json::Arr(g.bins.iter().map(|&v| Json::Num(v as f64)).collect()),
                )
                .set("expected", rounded(g.expected, 8))
        }
        "walk" => {
            let dims = count(req, "dims", 2, 1, 2)? as u32;
            let steps = count(req, "steps", 1000, 1, 20_000)? as u32;
            let walkers = count(req, "walkers", 1, 1, 16)? as u32;
            if (steps as usize + 1) * walkers as usize * dims as usize > 200_000 {
                return Err(Error::budget("Too many steps for this many walkers"));
            }
            let w = chance::walk(dims, steps, walkers, s);
            Json::obj()
                .set("rms", rounded(chance::rms(&w, dims), 6))
                .set(
                    "walks",
                    w.into_iter()
                        .map(|p| Json::Arr(p.into_iter().map(|v| Json::Num(v as f64)).collect()))
                        .collect::<Vec<_>>(),
                )
        }
        "clt" => {
            let d = Dist::from_name(req.get("dist").and_then(Json::as_str).unwrap_or("dice"))
                .ok_or_else(|| {
                    Error::invalid("\"dist\" must be uniform, exponential, dice or coin")
                })?;
            let n = count(req, "n", 10, 1, 200)? as u32;
            let trials = count(req, "trials", 2000, 1, 20_000)? as u32;
            if n as usize * trials as usize > 1_000_000 {
                return Err(Error::budget("At most 10^6 draws"));
            }
            let bins = count(req, "bins", 40, 2, 120)?;
            let (mu, var) = d.moments();
            let sampled = chance::sample_means(d, n, trials, s, 40);
            let means = sampled.means;
            let hist = chance::histogram(d, n, &means, bins);
            let mean = means.iter().sum::<f64>() / trials as f64;
            let variance =
                means.iter().map(|m| (m - mean).powi(2)).sum::<f64>() / (trials.max(2) - 1) as f64;
            let (axis_lo, axis_hi) = d.axis();
            let (xs, ps): (Vec<f64>, Vec<f64>) = d.parent().into_iter().unzip();
            Json::obj()
                .set("n", n as f64)
                .set("trials", trials as f64)
                .set(
                    "histogram",
                    Json::Arr(
                        hist.counts
                            .into_iter()
                            .map(|v| Json::Num(v as f64))
                            .collect(),
                    ),
                )
                .set("range", Json::Arr(vec![hist.lo.into(), hist.hi.into()]))
                .set("outside", hist.outside as f64)
                .set("normal", rounded(hist.normal, 7))
                .set("axis", Json::Arr(vec![axis_lo.into(), axis_hi.into()]))
                .set("discrete", d.least().is_some())
                .set(
                    "parent",
                    Json::obj()
                        .set("x", rounded(xs, 7))
                        .set("p", rounded(ps, 7))
                        .build(),
                )
                .set("draws", rounded(sampled.draws, 6))
                .set("means", rounded(means.into_iter().take(500), 7))
                .set("mean", mean)
                .set("variance", variance)
                .set("expectedMean", mu)
                .set("expectedVariance", var / n as f64)
        }
        _ => return Err(Error::invalid("\"experiment\" must be galton, walk or clt")),
    };
    Ok(out.set("seed", s as f64).set("evidence", "sampled").build())
}

// ---------- waves ----------

/// Up to `max` objects under `key` (absent means none).
fn objects<'a>(req: &'a Json, key: &str, max: usize) -> Result<Vec<&'a Json>> {
    match req.get(key) {
        None | Some(Json::Null) => Ok(Vec::new()),
        Some(Json::Arr(v)) if v.len() <= max => Ok(v.iter().collect()),
        Some(Json::Arr(_)) => Err(Error::budget(format!(
            "\"{key}\" holds at most {max} items"
        ))),
        _ => Err(Error::invalid(format!("\"{key}\" must be an array"))),
    }
}

fn within(req: &Json, key: &str, default: f64, lo: f64, hi: f64) -> Result<f64> {
    let v = num_or(req, key, default)?;
    if !(lo..=hi).contains(&v) {
        return Err(Error::invalid(format!(
            "\"{key}\" must be from {lo} to {hi}"
        )));
    }
    Ok(v)
}

pub fn wave(req: &Json) -> Result<Json> {
    use crate::wave::{self, Drop, Lens, Scene, Tone};
    let width = count(req, "width", 160, 8, wave::MAX_SIDE)?;
    let height = count(req, "height", 120, 8, wave::MAX_SIDE)?;
    if width * height > wave::MAX_CELLS {
        return Err(Error::budget(format!(
            "The tank holds at most {} cells",
            wave::MAX_CELLS
        )));
    }
    let (w, h) = (width as f64, height as f64);
    let c = within(req, "c", 1.0, 0.01, 10.0)?;
    let dt = within(req, "dt", 0.5, 0.001, 10.0)?;
    if c * dt > wave::CFL + 1e-12 {
        return Err(Error::invalid(format!(
            "c·dt is {}, above the CFL limit 1/√2 ≈ 0.7071, where the scheme blows up",
            round_sig(c * dt, 4)
        )));
    }
    let damping = within(req, "damping", 0.0, 0.0, 2.0)?;
    let open = req.get("open").and_then(Json::as_bool).unwrap_or(false);
    let walls = objects(req, "walls", 64)?
        .into_iter()
        .map(|r| match r {
            Json::Arr(v) if v.len() == 4 => {
                let mut q = [0usize; 4];
                for (k, x) in v.iter().enumerate() {
                    match x.as_f64() {
                        Some(x) if x.fract() == 0.0 && (0.0..=4096.0).contains(&x) => {
                            q[k] = x as usize
                        }
                        _ => {
                            return Err(Error::invalid(
                                "Each wall is [x0, y0, x1, y1] in whole cells",
                            ));
                        }
                    }
                }
                Ok(q)
            }
            _ => Err(Error::invalid(
                "Each wall is [x0, y0, x1, y1] in whole cells",
            )),
        })
        .collect::<Result<Vec<_>>>()?;
    let lenses = objects(req, "lenses", 8)?
        .into_iter()
        .map(|l| {
            Ok(Lens {
                x: within(l, "x", w / 2.0, 0.0, w)?,
                y: within(l, "y", h / 2.0, 0.0, h)?,
                r: within(l, "r", 10.0, 0.5, w.max(h))?,
                n: within(l, "n", 1.5, 1.0, 4.0)?,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let step = |o: &Json, key: &str| -> Result<usize> { count(o, key, 0, 0, 10_000_000) };
    let drops = objects(req, "drops", 64)?
        .into_iter()
        .map(|d| {
            Ok(Drop {
                x: within(d, "x", w / 2.0, 0.0, w)?,
                y: within(d, "y", h / 2.0, 0.0, h)?,
                at: step(d, "at")?,
                amp: within(d, "amp", 1.0, -10.0, 10.0)?,
                width: within(d, "width", 2.5, 0.5, 20.0)?,
                wavelength: within(d, "wavelength", 0.0, 0.0, 200.0)?,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let tones = objects(req, "tones", 8)?
        .into_iter()
        .map(|t| {
            let (fx, fy) = pair(t, "from")?;
            let (tx, ty) = pair(t, "to")?;
            let inside = |x: f64, y: f64| (0.0..=w).contains(&x) && (0.0..=h).contains(&y);
            if !inside(fx, fy) || !inside(tx, ty) {
                return Err(Error::invalid("A tone's ends must lie in the tank"));
            }
            Ok(Tone {
                from: (fx, fy),
                to: (tx, ty),
                at: step(t, "at")?,
                amp: within(t, "amp", 1.0, -10.0, 10.0)?,
                period: within(t, "period", 12.0, 2.0 * dt, 1000.0)?,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let from = count(req, "from", 0, 0, 10_000_000)?;
    let frames = count(req, "frames", 60, 1, 240)?;
    let every = count(req, "every", 2, 1, 64)?;
    if frames * width * height > 4_000_000 {
        return Err(Error::budget("At most 4,000,000 cells across all frames"));
    }
    let range = within(req, "range", 1.0, 1e-6, 1e6)?;
    let scene = Scene {
        width,
        height,
        c,
        dt,
        damping,
        open,
        walls,
        lenses,
        drops,
        tones,
    };
    let take = scene
        .play(from, frames, every, wave::MAX_WORK)
        .ok_or_else(|| {
            Error::budget("This stretch needs too many steps from rest; start again or add damping")
        })?;
    let mut clamped = 0;
    let packed: Vec<Json> = take
        .frames
        .iter()
        .map(|f| {
            let (s, k) = wave::pack(f, range);
            clamped += k;
            Json::from(s)
        })
        .collect();
    Ok(Json::obj()
        .set("width", width)
        .set("height", height)
        .set("from", from)
        .set("every", every)
        .set("start", take.start)
        .set("frames", Json::Arr(packed))
        .set("energy", rounded(take.energy, 9))
        .set("range", range)
        .set("clamped", clamped)
        .set("courant", round_sig(c * dt, 6))
        .set("evidence", "numerical")
        .build())
}

// ---------- topology ----------

pub fn morse(req: &Json) -> Result<Json> {
    use crate::morse::{self, Kind, Surface};
    let name = req.get("surface").and_then(Json::as_str).unwrap_or("torus");
    let s = Surface::from_name(name).ok_or_else(|| {
        Error::invalid(format!(
            "\"surface\" must be one of {}",
            morse::ALL.map(|s| s.name()).join(", ")
        ))
    })?;
    let detail = count(req, "detail", 1, 1, 3)?;
    let m = morse::build(s, detail);
    let f = morse::study(&m);
    let total = |k: Kind| -> i64 {
        f.criticals
            .iter()
            .filter(|c| c.kind == k)
            .map(|c| c.index.unsigned_abs() as i64)
            .sum()
    };
    let criticals: Vec<Json> = f
        .criticals
        .iter()
        .map(|c| {
            Json::obj()
                .set("vertex", c.vertex)
                .set(
                    "kind",
                    match c.kind {
                        Kind::Minimum => "minimum",
                        Kind::Saddle => "saddle",
                        Kind::Maximum => "maximum",
                    },
                )
                .set("index", c.index as i64)
                .build()
        })
        .collect();
    // χ = 2 − 2g − b for an orientable surface, χ = 2 − k − b otherwise.
    let rest = 2 - f.euler - f.boundaries as i64;
    let mut out = Json::obj()
        .set("surface", s.name())
        .set("positions", rounded(m.pos.iter().flatten().copied(), 5))
        .set(
            "triangles",
            Json::Arr(m.tris.iter().flatten().map(|&v| v.into()).collect()),
        )
        .set("criticals", Json::Arr(criticals))
        .set(
            "counts",
            Json::obj()
                .set("minima", total(Kind::Minimum))
                .set("saddles", total(Kind::Saddle))
                .set("maxima", total(Kind::Maximum))
                .build(),
        )
        .set("vertices", f.vertices)
        .set("edges", f.edges)
        .set("faces", f.faces)
        .set("euler", f.euler)
        .set("orientable", f.orientable)
        .set("boundaries", f.boundaries);
    out = if f.orientable {
        out.set("genus", rest / 2)
    } else {
        out.set("crosscaps", rest)
    };
    Ok(out
        .set("evidence", "exact")
        .set("positionEvidence", "numerical")
        .build())
}

// ---------- ladders ----------

/// Longest printed rung before a ladder stops climbing: derivatives can swell.
const MAX_RUNG_CHARS: usize = 1600;

/// Compiles `e` over `vars` (slots first) with `env` after them, naming any variable
/// that has no value.
pub(crate) fn compiled(
    e: &Expr,
    vars: &[String],
    env: &[(String, f64)],
) -> Result<(Program, Vec<f64>)> {
    let mut slots = vars.to_vec();
    let mut values = vec![0.0; vars.len()];
    for (k, v) in env {
        if !slots.contains(k) {
            slots.push(k.clone());
            values.push(*v);
        }
    }
    let missing: Vec<String> = e
        .variables()
        .into_iter()
        .filter(|v| !slots.contains(v))
        .collect();
    if !missing.is_empty() {
        return Err(Error::invalid(format!(
            "Give a value for {}",
            missing.join(", ")
        )));
    }
    Ok((Program::compile(e, &slots)?, values))
}

fn extent(xs: &[f64]) -> (Option<f64>, Option<f64>) {
    let (lo, hi) = xs
        .iter()
        .filter(|v| v.is_finite())
        .fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), &v| {
            (a.min(v), b.max(v))
        });
    (lo.is_finite().then_some(lo), hi.is_finite().then_some(hi))
}

fn rung(values: Vec<f64>) -> crate::json::ObjBuilder {
    let (lo, hi) = extent(&values);
    Json::obj()
        .set("values", rounded(values, 6))
        .set("min", lo)
        .set("max", hi)
}

/// `ladder`: a function with its successive derivatives, its successive integrals, or
/// its partial derivatives in two variables, each as an expression and samples.
pub fn ladder(req: &Json) -> Result<Json> {
    match req
        .get("kind")
        .and_then(Json::as_str)
        .unwrap_or("derivatives")
    {
        "derivatives" => derivative_ladder(req),
        "integrals" => integral_ladder(req),
        "partials" => partial_ladder(req),
        _ => Err(Error::invalid(
            "\"kind\" must be derivatives, integrals or partials",
        )),
    }
}

fn derivative_ladder(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let (from, to) = interval(req, "range")?;
    let order = count(req, "order", 6, 1, 8)?;
    let n = count(req, "samples", 240, 8, 1000)?;
    let env = env(req)?;
    let mut rungs = Vec::new();
    let mut current = e;
    let mut stopped = false;
    for k in 0..=order {
        if k > 0 {
            let next = derivative(&current, &v);
            if to_text(&next).chars().count() > MAX_RUNG_CHARS {
                stopped = true;
                break;
            }
            current = next;
        }
        let (p, mut vals) = compiled(&current, std::slice::from_ref(&v), &env)?;
        let samples = (0..n)
            .map(|i| p.eval_at(&mut vals, 0, from + (to - from) * i as f64 / (n - 1) as f64))
            .collect();
        rungs.push(
            rung(samples)
                .set("order", k)
                .set("expr", formatted(&current))
                .build(),
        );
    }
    Ok(Json::obj()
        .set("rungs", rungs)
        .set("stopped", stopped)
        .set("evidence", "exact")
        .set("valuesEvidence", "sampled")
        .build())
}

fn integral_ladder(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let (from, to) = interval(req, "range")?;
    let order = count(req, "order", 4, 1, 8)?;
    let n = count(req, "samples", 240, 8, 1000)?;
    let (p, mut vals) = compiled(&e, std::slice::from_ref(&v), &env(req)?)?;
    // A fine grid of an even multiple of the output spacing, about 4000 intervals.
    let per = (4000 / (n - 1)).max(2) & !1;
    let fine = per * (n - 1);
    let h = (to - from) / fine as f64;
    let mut f = Vec::with_capacity(fine + 1);
    for i in 0..=fine {
        let t = from + h * i as f64;
        let y = p.eval_at(&mut vals, 0, t);
        if !y.is_finite() {
            return Err(Error::undefined(format!(
                "Undefined at {v} = {}: improper integrals are out of scope",
                round_sig(t, 4)
            )));
        }
        f.push(y);
    }
    let (levels, bound) = crate::calculus::repeated_integrals(&f, h, order);
    // A pole between samples leaves finite but huge values; the two grids then disagree.
    let scale = levels
        .iter()
        .flatten()
        .chain(&f)
        .fold(0.0f64, |m, v| m.max(v.abs()));
    if bound.is_nan() || bound > 1e-4 * (1.0 + scale) || !scale.is_finite() {
        return Err(Error::undefined(
            "Too steep or singular here to integrate reliably: improper integrals are out of scope",
        ));
    }
    let pick = |xs: &[f64], step: usize| (0..n).map(|i| xs[i * step]).collect::<Vec<_>>();
    let mut rungs = vec![
        rung(pick(&f, per))
            .set("order", 0usize)
            .set("expr", formatted(&e))
            .build(),
    ];
    for (k, level) in levels.iter().enumerate() {
        rungs.push(rung(pick(level, per / 2)).set("order", k + 1).build());
    }
    Ok(Json::obj()
        .set("rungs", rungs)
        .set("errorEstimate", bound)
        .set("evidence", "numerical")
        .build())
}

fn partial_ladder(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let vars = names(req, "vars", &["x", "y"], 2)?;
    if vars.len() != 2 {
        return Err(Error::invalid("\"vars\" must name two variables"));
    }
    let (x, y) = (interval(req, "x")?, interval(req, "y")?);
    let order = count(req, "order", 2, 1, 3)?;
    let n = count(req, "n", 64, 4, 160)?;
    let rungs_count = (order + 1) * (order + 2) / 2;
    if n * n * rungs_count > 120_000 {
        return Err(Error::budget(
            "A ladder of partials holds at most 120000 values",
        ));
    }
    let env = env(req)?;
    // ∂x^i ∂y^j f for i + j ≤ order, by total order, x-heavy first.
    let mut by_x = vec![e.clone()];
    for _ in 0..order {
        by_x.push(derivative(by_x.last().expect("non-empty"), &vars[0]));
    }
    let mut rungs = Vec::new();
    for total in 0..=order {
        for i in (0..=total).rev() {
            let j = total - i;
            let mut d = by_x[i].clone();
            for _ in 0..j {
                d = derivative(&d, &vars[1]);
            }
            if to_text(&d).chars().count() > MAX_RUNG_CHARS {
                return Err(Error::budget("A partial derivative grew too long to show"));
            }
            let (p, mut vals) = compiled(&d, &vars, &env)?;
            let mut out = Vec::with_capacity(n * n);
            for r in 0..n {
                vals[1] = y.0 + (y.1 - y.0) * r as f64 / (n - 1) as f64;
                for c in 0..n {
                    vals[0] = x.0 + (x.1 - x.0) * c as f64 / (n - 1) as f64;
                    out.push(p.eval(&vals));
                }
            }
            rungs.push(
                rung(out)
                    .set("dx", i)
                    .set("dy", j)
                    .set("expr", formatted(&d))
                    .build(),
            );
        }
    }
    // Clairaut: ∂y∂x f against ∂x∂y f, the order of differentiation swapped.
    let mixed = (order >= 2)
        .then(|| {
            let yx = derivative(&by_x[1], &vars[1]);
            let xy = derivative(&derivative(&e, &vars[1]), &vars[0]);
            equivalent(&yx, &xy).map(|v| verdict_json(&v))
        })
        .transpose()?;
    Ok(Json::obj()
        .set("rungs", rungs)
        .set("n", n)
        .set("mixed", mixed)
        .set("evidence", "exact")
        .set("valuesEvidence", "sampled")
        .build())
}

#[cfg(test)]
mod tests {
    use crate::json::Json;
    use crate::protocol::handle;

    fn ok(req: &str) -> String {
        let r = handle(req);
        assert!(r.starts_with("{\"ok\":true"), "{req} → {r}");
        r
    }

    #[test]
    fn taylor_polynomial_prints_rounded_coefficients() {
        let r = ok(r#"{"op":"taylor","expr":"sin x","at":1.5,"order":3}"#);
        let text = r
            .split("\"text\":\"")
            .nth(1)
            .unwrap()
            .split('"')
            .next()
            .unwrap();
        assert!(!text.contains("99999") && !text.contains("00000"), "{text}");
    }

    #[test]
    fn every_new_op_answers_and_bounds_its_input() {
        ok(r#"{"op":"grid","expr":"x^2 - y^2","x":[-1,1],"y":[-1,1],"nx":8,"ny":8}"#);
        let r = ok(r#"{"op":"contour","expr":"x^2 + y^2 = 1","x":[-2,2],"y":[-2,2]}"#);
        assert!(r.contains("\"segments\":"));
        ok(r#"{"op":"parametric","exprs":["cos t","sin t"],"from":0,"to":6.28}"#);
        let r = ok(
            r#"{"op":"ode","vars":["x","v"],"rates":["v","-k x"],"env":{"k":1},"initial":[[1,0],[2,0]],"dt":0.01,"steps":100,"every":10}"#,
        );
        assert!(r.contains("\"stop\":\"done\""));
        let r = ok(r#"{"op":"taylor","expr":"cos x","order":4,"from":-3,"to":3}"#);
        assert!(r.contains("\"evidence\":\"exact\"") && r.contains("1/24"));
        ok(
            r#"{"op":"fourier","expr":"sign(x)","from":-3.14159,"to":3.14159,"terms":9,"orders":[1,3,9]}"#,
        );
        ok(r#"{"op":"fourier","mode":"curve","exprs":["cos t","sin(2t)"],"keep":20}"#);
        let r = ok(r#"{"op":"riemann","expr":"x^2","from":0,"to":1,"n":4,"rule":"left"}"#);
        assert!(r.contains("\"sum\":0.21875"));
        let r =
            ok(r#"{"op":"complex.grid","expr":"(z^2+1)/(z-2)","width":40,"height":40,"span":6}"#);
        assert!(r.contains("\"poles\":[{"));
        let r = ok(r#"{"op":"complex.contour","expr":"1/z","radius":1}"#);
        assert!(r.contains("\"residueSum\":{\"re\":1"));
        ok(r#"{"op":"fractal","width":16,"height":16,"orbit":[-1,0]}"#);
        let r = ok(r#"{"op":"polytope","family":"cube","dim":4,"rotation":[[0,3,0.5]],"slice":0}"#);
        assert!(r.contains("\"fVector\":[16,32,24,8]") && r.contains("\"euler\":0"));
        let r = ok(r#"{"op":"matrix","entries":[[2,1],[1,2]]}"#);
        assert!(r.contains("\"text\":\"3\""));
        ok(r#"{"op":"number","task":"gcd","a":240,"b":46}"#);
        let r = ok(r#"{"op":"number","task":"factor","n":"600851475143"}"#);
        assert!(r.contains("6857"));
        ok(r#"{"op":"number","task":"crt","residues":[2,3,2],"moduli":[3,5,7]}"#);
        ok(r#"{"op":"chance","experiment":"clt","dist":"dice","n":5,"trials":100}"#);
        ok(r#"{"op":"chance","experiment":"galton","rows":10,"balls":50}"#);
        let r = ok(
            r#"{"op":"wave","width":40,"height":30,"drops":[{"x":20,"y":15}],"frames":3,"every":4}"#,
        );
        assert!(r.contains("\"evidence\":\"numerical\"") && !r.contains("\\"));
        let r = ok(r#"{"op":"morse","surface":"triple-torus"}"#);
        assert!(r.contains("\"euler\":-4") && r.contains("\"genus\":3"));
        let r = ok(r#"{"op":"morse","surface":"klein"}"#);
        assert!(r.contains("\"crosscaps\":2") && r.contains("\"orientable\":false"));
        for bad in [
            r#"{"op":"grid","expr":"x","x":[0,1],"y":[0,1],"nx":400,"ny":400}"#,
            r#"{"op":"fractal","width":512,"height":512}"#,
            r#"{"op":"ode","vars":["x"],"rates":["x"],"initial":[[1],[1],[1],[1],[1],[1],[1],[1],[1]],"dt":0.001,"steps":50000,"every":1}"#,
            r#"{"op":"complex.contour","expr":"1/z","radius":1,"center":[1,0],"points":16}"#,
            r#"{"op":"polytope","dim":9}"#,
            r#"{"op":"wave","c":1,"dt":0.8}"#,
            r#"{"op":"wave","width":300,"height":300}"#,
            r#"{"op":"wave","from":9000000,"frames":10}"#,
            r#"{"op":"morse","surface":"pretzel"}"#,
            r#"{"op":"contour","expr":"x + = y","x":[0,1],"y":[0,1]}"#,
        ] {
            assert!(handle(bad).starts_with("{\"ok\":false"), "{bad}");
        }
    }
    #[test]
    fn ladders_climb_derivatives_integrals_and_partials() {
        // sin climbs back to itself after four derivatives.
        let r =
            ok(r#"{"op":"ladder","expr":"sin t","var":"t","range":[0,1],"order":4,"samples":8}"#);
        assert!(
            r.contains("\"text\":\"-cos(t)\"") && r.matches("\"text\":\"sin(t)\"").count() == 2
        );
        // ∫ cos, taken twice from 0, is 1 − cos t; at π that is 2.
        let r = ok(
            r#"{"op":"ladder","kind":"integrals","expr":"cos t","var":"t","range":[0,3.141592653589793],"order":2,"samples":9}"#,
        );
        let v = crate::json::parse(&r).unwrap();
        let rungs = v.get("result").and_then(|r| r.get("rungs")).unwrap();
        let Json::Arr(rungs) = rungs else { panic!() };
        let Some(Json::Arr(last)) = rungs[2].get("values") else {
            panic!()
        };
        assert!((last[8].as_f64().unwrap() - 2.0).abs() < 1e-5);
        // Mixed partials agree, exactly.
        let r = ok(
            r#"{"op":"ladder","kind":"partials","expr":"x^3 y^2 + e^(x y)","x":[-1,1],"y":[-1,1],"n":8}"#,
        );
        assert!(r.contains("\"verdict\":\"identical\""));
        for bad in [
            r#"{"op":"ladder","expr":"t","var":"t","range":[0,1],"order":9}"#,
            r#"{"op":"ladder","kind":"partials","expr":"x y","x":[-1,1],"y":[-1,1],"n":160,"order":3}"#,
            r#"{"op":"ladder","kind":"integrals","expr":"1/t","var":"t","range":[-1,1]}"#,
            r#"{"op":"ladder","kind":"limits","expr":"t"}"#,
        ] {
            assert!(handle(bad).starts_with("{\"ok\":false"), "{bad}");
        }
    }

    #[test]
    fn ode_lets_a_state_be_called_t() {
        let named = |v: &str| {
            ok(&format!(
                r#"{{"op":"ode","vars":["{v}","y"],"rates":["y","-{v}"],"initial":[1,0],"dt":0.1,"steps":10}}"#
            ))
        };
        assert_eq!(named("t"), named("u"));
    }
}
