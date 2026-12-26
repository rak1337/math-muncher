//! The engine's one public surface for other languages: a JSON request in, a JSON
//! response out. The WebAssembly build and the `omd` CLI are thin wrappers around
//! [`handle`]. See `PROTOCOL.md` at the repository root for every operation.
//!
//! ```text
//! → {"op":"derive","expr":"x^2 sin x"}
//! ← {"ok":true,"result":{"derivative":{"text":"…","latex":"…","mathml":"…"},"evidence":"exact"}}
//! ← {"ok":false,"error":{"kind":"parse","message":"…","span":[3,4]}}
//! ```
//!
//! Every numerical result names its evidence: `exact`, `numerical` or `sampled`.

use crate::calculus::{derivative, integrate, nth_derivative};
use crate::equiv::{Verdict, equivalent};
use crate::error::{Error, ErrorKind, Result};
use crate::eval::Program;
use crate::expr::{Expr, Func};
use crate::json::{self, Json};
use crate::parse::{MAX_INPUT_CHARS, parse};
use crate::plot::{self, Curve, Kind, MAX_SAMPLE_EVALUATIONS, Window};
use crate::print::{to_latex, to_mathml, to_text};
use crate::simplify::{expand, simplify};

/// Protocol version. Additive changes keep it; breaking changes bump it.
pub const PROTOCOL: u32 = 1;
pub const MAX_REQUEST_BYTES: usize = 64 * 1024;
const MAX_INTEGRATE_EVALUATIONS: usize = 200_000;
const MAX_ORDER: u32 = 8;

const OPS: [&str; 34] = [
    "capabilities",
    "parse",
    "simplify",
    "expand",
    "derive",
    "evaluate",
    "sample",
    "integrate",
    "antiderivative",
    "limit",
    "analyze",
    "equivalent",
    "study",
    "muncher.round",
    "grid",
    "contour",
    "parametric",
    "ode",
    "taylor",
    "fourier",
    "riemann",
    "complex.grid",
    "complex.contour",
    "fractal",
    "polytope",
    "matrix",
    "number",
    "chance",
    "wave",
    "morse",
    "ladder",
    "iterate",
    "zoom",
    "zeta",
];

/// A rewrite that met a division by zero (0/0, 1/0) is undefined, not a number.
fn defined(e: Expr) -> Result<Expr> {
    fn nan(e: &Expr) -> bool {
        match e {
            Expr::Float(v) => v.is_nan(),
            Expr::Add(xs) | Expr::Mul(xs) => xs.iter().any(nan),
            Expr::Pow(b, x) => nan(b) || nan(x),
            Expr::Func(_, x) => nan(x),
            _ => false,
        }
    }
    if nan(&e) {
        Err(Error::undefined("Undefined: this divides by zero"))
    } else {
        Ok(e)
    }
}

/// Handles one request and always returns a response envelope, never panics on input.
pub fn handle(request: &str) -> String {
    let response = match run(request) {
        Ok(result) => Json::obj().set("ok", true).set("result", result).build(),
        Err(e) => Json::obj()
            .set("ok", false)
            .set("error", error_json(&e))
            .build(),
    };
    response.to_string()
}

pub(crate) fn error_json(e: &Error) -> Json {
    Json::obj()
        .set("kind", e.kind.as_str())
        .set("message", e.message.as_str())
        .set(
            "span",
            e.span.map(|(a, b)| Json::Arr(vec![a.into(), b.into()])),
        )
        .build()
}

fn run(request: &str) -> Result<Json> {
    if request.len() > MAX_REQUEST_BYTES {
        return Err(Error::new(
            ErrorKind::Budget,
            format!("Requests are limited to {MAX_REQUEST_BYTES} bytes"),
        ));
    }
    let req = json::parse(request).map_err(|m| Error::invalid(format!("Invalid JSON: {m}")))?;
    let op = req
        .get("op")
        .and_then(Json::as_str)
        .ok_or_else(|| Error::invalid("Missing \"op\""))?;
    match op {
        "capabilities" => Ok(capabilities()),
        "parse" => {
            let e = expr(&req, "expr")?;
            Ok(Json::obj()
                .set("expr", formatted(&e))
                .set("variables", strings(e.variables()))
                .build())
        }
        "simplify" => {
            let e = defined(simplify(&expr(&req, "expr")?))?;
            Ok(Json::obj()
                .set("expr", formatted(&e))
                .set("evidence", "exact")
                .build())
        }
        "expand" => {
            let e = defined(expand(&expr(&req, "expr")?)?)?;
            Ok(Json::obj()
                .set("expr", formatted(&e))
                .set("evidence", "exact")
                .build())
        }
        "derive" => derive(&req),
        "evaluate" => evaluate(&req),
        "sample" => sample(&req),
        "integrate" => integral(&req),
        "antiderivative" => antiderivative(&req),
        "limit" => limit(&req),
        "analyze" => analyze(&req),
        "equivalent" => equiv(&req),
        "study" => study(&req),
        "muncher.round" => crate::muncher::round_json(&req),
        "grid" => crate::explore::grid(&req),
        "contour" => crate::explore::contour(&req),
        "parametric" => crate::explore::parametric(&req),
        "ode" => crate::explore::ode(&req),
        "taylor" => crate::explore::taylor(&req),
        "fourier" => crate::explore::fourier(&req),
        "riemann" => crate::explore::riemann(&req),
        "complex.grid" => crate::explore::complex_grid(&req),
        "complex.contour" => crate::explore::complex_contour(&req),
        "fractal" => crate::explore::fractal(&req),
        "polytope" => crate::explore::polytope(&req),
        "matrix" => crate::explore::matrix(&req),
        "number" => crate::explore::number(&req),
        "chance" => crate::explore::chance(&req),
        "wave" => crate::explore::wave(&req),
        "morse" => crate::explore::morse(&req),
        "ladder" => crate::explore::ladder(&req),
        "iterate" => crate::explore::iterate(&req),
        "zoom" => crate::zoom::zoom(&req),
        "zeta" => crate::zeta::zeta_op(&req),
        other => Err(Error::new(
            ErrorKind::Unsupported,
            format!("Unknown op \"{other}\""),
        )),
    }
}

fn capabilities() -> Json {
    Json::obj()
        .set("engine", crate::VERSION)
        .set("protocol", PROTOCOL as usize)
        .set("ops", strings(OPS.iter().map(|s| s.to_string())))
        .set(
            "functions",
            strings(Func::ALL.iter().map(|f| f.name().to_string())),
        )
        .set("constants", strings(["pi", "e", "tau"].map(String::from)))
        .set(
            "muncherTiers",
            strings(crate::muncher::TIERS.iter().map(|t| t.to_string())),
        )
        .set(
            "limits",
            Json::obj()
                .set("inputChars", MAX_INPUT_CHARS)
                .set("requestBytes", MAX_REQUEST_BYTES)
                .set("sampleEvaluations", MAX_SAMPLE_EVALUATIONS)
                .set("integrateEvaluations", MAX_INTEGRATE_EVALUATIONS)
                .set("derivativeOrder", MAX_ORDER as usize)
                .build(),
        )
        .build()
}

// ---------- request fields ----------

/// Parses `req[key]`. Parse errors keep their span and name the field.
pub(crate) fn expr(req: &Json, key: &str) -> Result<Expr> {
    let src = req
        .get(key)
        .and_then(Json::as_str)
        .ok_or_else(|| Error::invalid(format!("Missing \"{key}\" (a string)")))?;
    parse(src)
}

pub(crate) fn var(req: &Json) -> Result<String> {
    match req.get("var") {
        None | Some(Json::Null) => Ok("x".into()),
        Some(Json::Str(v)) if valid_var(v) => Ok(v.clone()),
        _ => Err(Error::invalid(
            "\"var\" must be a variable name such as \"x\"",
        )),
    }
}

pub(crate) fn valid_var(v: &str) -> bool {
    let mut cs = v.chars();
    cs.next().is_some_and(char::is_alphabetic)
        && cs.all(|c| c.is_alphanumeric() || c == '_')
        && Func::from_name(v).is_none()
        && !matches!(v, "pi" | "e" | "tau")
}

pub(crate) fn num(req: &Json, key: &str) -> Result<f64> {
    req.get(key)
        .and_then(Json::as_f64)
        .filter(|v| v.is_finite())
        .ok_or_else(|| Error::invalid(format!("\"{key}\" must be a finite number")))
}

pub(crate) fn num_or(req: &Json, key: &str, default: f64) -> Result<f64> {
    match req.get(key) {
        None | Some(Json::Null) => Ok(default),
        Some(_) => num(req, key),
    }
}

pub(crate) fn env(req: &Json) -> Result<Vec<(String, f64)>> {
    match req.get("env") {
        None | Some(Json::Null) => Ok(Vec::new()),
        Some(Json::Obj(kv)) => kv
            .iter()
            .map(|(k, v)| {
                if !valid_var(k) {
                    return Err(Error::invalid(format!(
                        "\"env.{k}\" is not a valid variable name"
                    )));
                }
                match v.as_f64() {
                    Some(x) if x.is_finite() => Ok((k.clone(), x)),
                    _ => Err(Error::invalid(format!(
                        "\"env.{k}\" must be a finite number"
                    ))),
                }
            })
            .collect(),
        Some(_) => Err(Error::invalid("\"env\" must be an object of numbers")),
    }
}

pub(crate) fn range(req: &Json) -> Result<(f64, f64)> {
    let (a, b) = (num(req, "from")?, num(req, "to")?);
    if a == b {
        return Err(Error::invalid("\"from\" and \"to\" must differ"));
    }
    Ok((a, b))
}

/// A compiled function of `var` with every other variable fixed by `env`.
pub(crate) struct Bound {
    pub(crate) program: Program,
    pub(crate) values: Vec<f64>,
    pub(crate) slot: usize,
}

pub(crate) fn bind(e: &Expr, var: &str, env: &[(String, f64)]) -> Result<Bound> {
    let missing: Vec<String> = e
        .variables()
        .into_iter()
        .filter(|v| v != var && !env.iter().any(|(k, _)| k == v))
        .collect();
    if !missing.is_empty() {
        return Err(Error::invalid(format!(
            "Give a value for {}",
            missing.join(", ")
        )));
    }
    let mut slots = vec![var.to_string()];
    let mut values = vec![0.0];
    for (k, v) in env {
        if k != var {
            slots.push(k.clone());
            values.push(*v);
        }
    }
    Ok(Bound {
        program: Program::compile(e, &slots)?,
        values,
        slot: 0,
    })
}

pub(crate) fn formatted(e: &Expr) -> Json {
    Json::obj()
        .set("text", to_text(e))
        .set("latex", to_latex(e))
        .set("mathml", to_mathml(e))
        .build()
}

pub(crate) fn strings(xs: impl IntoIterator<Item = String>) -> Json {
    Json::Arr(xs.into_iter().map(Json::Str).collect())
}

fn order(req: &Json) -> Result<u32> {
    let k = num_or(req, "order", 1.0)?;
    if k.fract() != 0.0 || !(1.0..=MAX_ORDER as f64).contains(&k) {
        return Err(Error::invalid(format!(
            "\"order\" must be a whole number from 1 to {MAX_ORDER}"
        )));
    }
    Ok(k as u32)
}

/// Step functions differentiate to 0 between jumps; say so instead of implying more.
fn derivative_note(e: &Expr) -> Option<&'static str> {
    if e.contains_step() {
        Some("Zero between jumps; undefined at each jump.")
    } else if contains_abs(e) {
        Some("Undefined where the argument of |…| is zero.")
    } else {
        None
    }
}

fn contains_abs(e: &Expr) -> bool {
    match e {
        Expr::Func(Func::Abs, _) => true,
        Expr::Func(_, a) => contains_abs(a),
        Expr::Add(xs) | Expr::Mul(xs) => xs.iter().any(contains_abs),
        Expr::Pow(b, x) => contains_abs(b) || contains_abs(x),
        _ => false,
    }
}

// ---------- operations ----------

fn derive(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let d = nth_derivative(&e, &v, order(req)?);
    Ok(Json::obj()
        .set("derivative", formatted(&d))
        .set("evidence", "exact")
        .set("note", derivative_note(&e))
        .build())
}

fn antiderivative(req: &Json) -> Result<Json> {
    let e = expr(req, "expr")?;
    let v = var(req)?;
    let a = crate::antiderivative::antiderivative(&e, &v)?;
    let note = if a.uses_log_abs {
        "Add a constant. On each interval where the integrand is continuous the constant can differ."
    } else {
        "Add a constant."
    };
    Ok(Json::obj()
        .set("antiderivative", formatted(&a.expr))
        .set("evidence", "exact")
        .set(
            "check",
            match a.check {
                crate::antiderivative::Check::Symbolic => "symbolic",
                crate::antiderivative::Check::Numerical => "numerical",
            },
        )
        .set("note", note)
        .build())
}

fn limit(req: &Json) -> Result<Json> {
    use crate::limit::{Check, Lim, Point, Side};
    let e = expr(req, "expr")?;
    let v = var(req)?;
    let at = match req.get("at") {
        Some(Json::Num(x)) if x.is_finite() => Point::Finite(parse(&format!("{x}"))?),
        Some(Json::Str(s)) => match s.trim() {
            "inf" | "+inf" | "infinity" | "∞" | "+∞" => Point::PosInf,
            "-inf" | "-infinity" | "-∞" => Point::NegInf,
            other => Point::Finite(parse(other)?),
        },
        _ => {
            return Err(Error::invalid(
                "\"at\" must be a number, a constant such as \"pi/2\", or \"inf\" / \"-inf\"",
            ));
        }
    };
    let side = match req.get("side").and_then(Json::as_str) {
        None | Some("both") => Side::Both,
        Some("left") => Side::Left,
        Some("right") => Side::Right,
        Some(_) => {
            return Err(Error::invalid(
                "\"side\" must be \"both\", \"left\" or \"right\"",
            ));
        }
    };
    let r = crate::limit::limit(&e, &v, &at, side)?;
    let one = |l: &Lim| match l {
        Lim::Val(x) => Json::obj()
            .set("kind", "finite")
            .set("value", formatted(x))
            .set("approx", l.approx())
            .build(),
        Lim::PosInf => Json::obj()
            .set("kind", "infinite")
            .set("sign", 1i64)
            .build(),
        Lim::NegInf => Json::obj()
            .set("kind", "infinite")
            .set("sign", -1i64)
            .build(),
    };
    let mut out = Json::obj()
        .set("limit", r.limit.as_ref().map(one))
        .set("evidence", "exact")
        .set(
            "check",
            match r.check {
                Check::Numerical => "numerical",
                Check::None => "none",
            },
        );
    if let Some((left, right)) = &r.sides {
        out = out.set("left", one(left)).set("right", one(right));
    }
    Ok(out.build())
}

fn evaluate(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let env = env(req)?;
    // With no free variables left the simplifier may already have an exact rational.
    if e.variables().is_empty()
        && let Some(q) = e.as_rat()
    {
        return Ok(Json::obj()
            .set("value", q.to_f64())
            .set("exact", formatted(&e))
            .set("evidence", "exact")
            .build());
    }
    let first = e
        .variables()
        .into_iter()
        .next()
        .unwrap_or_else(|| "x".into());
    let b = bind(&e, &first, &env)?;
    let mut values = b.values.clone();
    values[b.slot] = match env.iter().find(|(k, _)| *k == first) {
        Some((_, v)) => *v,
        None if e.variables().is_empty() => 0.0,
        None => return Err(Error::invalid(format!("Give a value for {first}"))),
    };
    let y = b.program.eval(&values);
    if !y.is_finite() {
        return Err(Error::undefined("Undefined at this point"));
    }
    Ok(Json::obj()
        .set("value", y)
        .set("evidence", "numerical")
        .build())
}

pub(crate) fn curve_json(c: &Curve) -> Json {
    Json::obj()
        .set(
            "segments",
            Json::Arr(
                c.segments
                    .iter()
                    .map(|s| Json::Arr(s.iter().map(|&v| Json::Num(v)).collect()))
                    .collect(),
            ),
        )
        .set("evaluations", c.evaluations)
        .set("breaks", c.breaks)
        .set("truncated", c.truncated)
        .set("evidence", "sampled")
        .build()
}

fn window(req: &Json) -> Result<Window> {
    let (from, to) = range(req)?;
    let view = match req.get("yRange") {
        Some(Json::Arr(v)) if v.len() == 2 => match (v[0].as_f64(), v[1].as_f64()) {
            (Some(a), Some(b)) if a.is_finite() && b.is_finite() && a != b => (a, b),
            _ => return Err(Error::invalid("\"yRange\" must be two different numbers")),
        },
        None | Some(Json::Null) => (-(to - from).abs() * 0.5, (to - from).abs() * 0.5),
        _ => return Err(Error::invalid("\"yRange\" must be two different numbers")),
    };
    let base = num_or(req, "samples", 480.0)?.clamp(8.0, 4000.0) as usize;
    let budget =
        num_or(req, "budget", 24_000.0)?.clamp(64.0, MAX_SAMPLE_EVALUATIONS as f64) as usize;
    Ok(Window {
        from,
        to,
        view,
        base,
        budget,
    })
}

fn sample(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let b = bind(&e, &var(req)?, &env(req)?)?;
    Ok(curve_json(&plot::sample(
        &b.program,
        &b.values,
        b.slot,
        window(req)?,
    )))
}

pub(crate) fn integral_of(
    e: &Expr,
    v: &str,
    env: &[(String, f64)],
    a: f64,
    b: f64,
    tol: f64,
) -> Result<Json> {
    let bound = bind(e, v, env)?;
    let r = integrate(
        &bound.program,
        &bound.values,
        bound.slot,
        a,
        b,
        tol,
        MAX_INTEGRATE_EVALUATIONS,
    )?;
    Ok(Json::obj()
        .set("value", r.value)
        .set("errorEstimate", r.error_estimate)
        .set("evaluations", r.evaluations)
        .set("subintervals", r.subintervals)
        .set("converged", r.converged)
        .set("from", a)
        .set("to", b)
        .set("evidence", "numerical")
        .build())
}

fn integral(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let (a, b) = (num(req, "from")?, num(req, "to")?);
    let tol = num_or(req, "tolerance", 1e-10)?.clamp(1e-14, 1e-2);
    integral_of(&e, &var(req)?, &env(req)?, a, b, tol)
}

fn features_json(
    e: &Expr,
    d: &Expr,
    v: &str,
    env: &[(String, f64)],
    a: f64,
    b: f64,
) -> Result<Json> {
    let f = bind(e, v, env)?;
    let df = bind(d, v, env)?;
    let (lo, hi) = if a < b { (a, b) } else { (b, a) };
    let found = plot::features(&f.program, &df.program, &f.values, f.slot, lo, hi);
    let point = |x: f64, y: f64| Json::obj().set("x", x).set("y", y).build();
    Ok(Json::obj()
        .set(
            "roots",
            Json::Arr(found.roots.iter().map(|&(x, y)| point(x, y)).collect()),
        )
        .set(
            "extrema",
            Json::Arr(
                found
                    .extrema
                    .iter()
                    .map(|&(x, y, k)| {
                        Json::obj()
                            .set("x", x)
                            .set("y", y)
                            .set(
                                "kind",
                                if k == Kind::Minimum {
                                    "minimum"
                                } else {
                                    "maximum"
                                },
                            )
                            .build()
                    })
                    .collect(),
            ),
        )
        .set("grid", found.grid)
        .set("evaluations", found.evaluations)
        .set("evidence", "sampled")
        .build())
}

fn analyze(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let (a, b) = range(req)?;
    features_json(&e, &derivative(&e, &v), &v, &env(req)?, a, b)
}

fn equiv(req: &Json) -> Result<Json> {
    let a = expr(req, "a")?;
    let b = expr(req, "b")?;
    Ok(verdict_json(&equivalent(&a, &b)?))
}

pub(crate) fn verdict_json(v: &Verdict) -> Json {
    match v {
        Verdict::Identical => Json::obj()
            .set("verdict", "identical")
            .set("evidence", "exact")
            .build(),
        Verdict::Different { at, a, b } => Json::obj()
            .set("verdict", "different")
            .set("evidence", "numerical")
            .set(
                "at",
                Json::Obj(at.iter().map(|(k, x)| (k.clone(), Json::Num(*x))).collect()),
            )
            .set("a", *a)
            .set("b", *b)
            .build(),
        Verdict::AgreesNumerically { points } => Json::obj()
            .set("verdict", "agrees")
            .set("evidence", "sampled")
            .set("points", *points)
            .build(),
        Verdict::Inconclusive => Json::obj()
            .set("verdict", "inconclusive")
            .set("evidence", "sampled")
            .build(),
    }
}

/// Everything an explorer view needs for one function in one call: the simplified form,
/// its derivative, both curves, sampled features and, when `area` is given, an integral.
fn study(req: &Json) -> Result<Json> {
    let e = simplify(&expr(req, "expr")?);
    let v = var(req)?;
    let env = env(req)?;
    let w = window(req)?;
    let d = derivative(&e, &v);
    let f = bind(&e, &v, &env)?;
    let df = bind(&d, &v, &env)?;
    let mut out = Json::obj()
        .set("expr", formatted(&e))
        .set("derivative", formatted(&d))
        .set("derivativeNote", derivative_note(&e))
        .set(
            "parameters",
            strings(e.variables().into_iter().filter(|x| *x != v)),
        )
        .set(
            "curve",
            curve_json(&plot::sample(&f.program, &f.values, f.slot, w)),
        )
        .set(
            "derivativeCurve",
            curve_json(&plot::sample(&df.program, &df.values, df.slot, w)),
        )
        .set("features", features_json(&e, &d, &v, &env, w.from, w.to)?);
    if let Some(Json::Arr(area)) = req.get("area") {
        let bounds = (
            area.first().and_then(Json::as_f64),
            area.get(1).and_then(Json::as_f64),
        );
        let Some((a, b)) = (match bounds {
            (Some(a), Some(b)) if a.is_finite() && b.is_finite() => Some((a, b)),
            _ => None,
        }) else {
            return Err(Error::invalid("\"area\" must be two finite numbers"));
        };
        // An undefined integrand is a normal answer here, not a failed study.
        out = out.set(
            "integral",
            integral_of(&e, &v, &env, a, b, 1e-9)
                .unwrap_or_else(|err| Json::obj().set("error", error_json(&err)).build()),
        );
    }
    Ok(out.build())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(req: &str) -> Json {
        let r = json::parse(&handle(req)).unwrap();
        assert_eq!(r.get("ok"), Some(&Json::Bool(true)), "{req} → {r}");
        r.get("result").unwrap().clone()
    }
    fn err(req: &str) -> Json {
        let r = json::parse(&handle(req)).unwrap();
        assert_eq!(r.get("ok"), Some(&Json::Bool(false)), "{req} → {r}");
        r.get("error").unwrap().clone()
    }
    fn arr(j: &Json) -> &[Json] {
        match j {
            Json::Arr(v) => v,
            _ => panic!("not an array: {j}"),
        }
    }
    fn text(j: &Json, k: &str) -> String {
        j.get(k)
            .unwrap()
            .get("text")
            .unwrap()
            .as_str()
            .unwrap()
            .to_string()
    }

    #[test]
    fn zero_over_zero_stays_undefined() {
        for src in ["0/0", "sin(0)/0", "1/0"] {
            let r = handle(&format!("{{\"op\":\"simplify\",\"expr\":\"{src}\"}}"));
            assert!(r.contains("\"kind\":\"undefined\""), "{src} → {r}");
        }
    }

    #[test]
    fn derive_and_label_evidence() {
        let r = ok(r#"{"op":"derive","expr":"x^3 + sin x"}"#);
        assert_eq!(text(&r, "derivative"), "3x^2 + cos(x)");
        assert_eq!(r.get("evidence").unwrap().as_str(), Some("exact"));
        let r = ok(r#"{"op":"derive","expr":"floor x"}"#);
        assert!(r.get("note").unwrap().as_str().is_some());
    }

    #[test]
    fn errors_are_envelopes_with_spans() {
        let e = err(r#"{"op":"derive","expr":"x +* 2"}"#);
        assert_eq!(e.get("kind").unwrap().as_str(), Some("parse"));
        assert!(matches!(e.get("span"), Some(Json::Arr(_))));
        assert_eq!(
            err("not json").get("kind").unwrap().as_str(),
            Some("invalid")
        );
        assert_eq!(
            err(r#"{"op":"nope"}"#).get("kind").unwrap().as_str(),
            Some("unsupported")
        );
        let e = err(r#"{"op":"sample","expr":"a x","from":0,"to":1}"#);
        assert!(e.get("message").unwrap().as_str().unwrap().contains('a'));
    }

    #[test]
    fn integrates_and_reports_undefined_integrands() {
        let r = ok(r#"{"op":"integrate","expr":"x^2","from":0,"to":3}"#);
        assert!((r.get("value").unwrap().as_f64().unwrap() - 9.0).abs() < 1e-10);
        let e = err(r#"{"op":"integrate","expr":"1/x","from":-1,"to":1}"#);
        assert_eq!(e.get("kind").unwrap().as_str(), Some("undefined"));
    }

    #[test]
    fn antiderivatives_are_checked_or_refused() {
        let r = ok(r#"{"op":"antiderivative","expr":"x e^(x^2)"}"#);
        assert_eq!(r.get("evidence").unwrap().as_str(), Some("exact"));
        assert!(r.get("check").unwrap().as_str().is_some());
        let e = err(r#"{"op":"antiderivative","expr":"e^(x^2)"}"#);
        assert_eq!(e.get("kind").unwrap().as_str(), Some("unsupported"));
    }

    #[test]
    fn limits_report_both_sides() {
        let r = ok(r#"{"op":"limit","expr":"sin(x)/x","at":0}"#);
        assert_eq!(text(r.get("limit").unwrap(), "value"), "1");
        let r = ok(r#"{"op":"limit","expr":"1/x","at":0}"#);
        assert_eq!(r.get("limit"), Some(&Json::Null));
        assert_eq!(
            r.get("right").unwrap().get("sign").unwrap().as_f64(),
            Some(1.0)
        );
        let r = ok(r#"{"op":"limit","expr":"(1 + 1/x)^x","at":"inf"}"#);
        assert_eq!(text(r.get("limit").unwrap(), "value"), "e");
        let e = err(r#"{"op":"limit","expr":"ln x","at":0}"#);
        assert_eq!(e.get("kind").unwrap().as_str(), Some("undefined"));
    }

    #[test]
    fn study_bundles_one_view() {
        let r = ok(
            r#"{"op":"study","expr":"a sin x","env":{"a":2},"from":-4,"to":4,"yRange":[-3,3],"area":[0,3.14159265358979]}"#,
        );
        assert_eq!(text(&r, "derivative"), "a*cos(x)");
        assert_eq!(
            r.get("parameters"),
            Some(&Json::Arr(vec![Json::Str("a".into())]))
        );
        let area = r
            .get("integral")
            .unwrap()
            .get("value")
            .unwrap()
            .as_f64()
            .unwrap();
        assert!((area - 4.0).abs() < 1e-8);
        let roots = r.get("features").unwrap().get("roots").unwrap();
        assert!(matches!(roots, Json::Arr(v) if v.len() == 3));
    }

    #[test]
    fn exact_evaluation_when_possible() {
        let r = ok(r#"{"op":"evaluate","expr":"1/2 + 1/3"}"#);
        assert_eq!(text(&r, "exact"), "5/6");
        let r = ok(r#"{"op":"evaluate","expr":"sin x","env":{"x":0.5}}"#);
        assert_eq!(r.get("evidence").unwrap().as_str(), Some("numerical"));
    }

    #[test]
    fn iterate_finds_chaos_in_the_logistic_map() {
        let r =
            ok(r#"{"op":"iterate","expr":"r*x*(1-x)","env":{"r":2.5},"starts":[0.2],"steps":200}"#);
        let o = arr(&arr(r.get("orbits").unwrap())[0]);
        assert!((o.last().unwrap().as_f64().unwrap() - 0.6).abs() < 1e-9);
        let r = ok(
            r#"{"op":"iterate","expr":"r*x*(1-x)","sweep":{"param":"r","from":2.8,"to":4,"count":7,"skip":500,"keep":200}}"#,
        );
        let l: Vec<f64> = arr(r.get("sweep").unwrap().get("lyapunov").unwrap())
            .iter()
            .map(|v| v.as_f64().unwrap())
            .collect();
        assert!(l[0] < 0.0, "{l:?}");
        assert!((l[6] - std::f64::consts::LN_2).abs() < 0.08, "{l:?}");
        err(r#"{"op":"iterate","expr":"r*x","sweep":{"param":"x","from":0,"to":1}}"#);
        err(
            r#"{"op":"iterate","expr":"r*x","sweep":{"param":"r","from":0,"to":1,"count":1200,"skip":2000,"keep":200}}"#,
        );
    }

    #[test]
    fn zeta_zeros_and_their_bounds() {
        let r = ok(r#"{"op":"zeta","zeros":3,"psi":{"to":20,"samples":16,"orders":[0,3]}}"#);
        assert_eq!(r.get("evidence").and_then(Json::as_str), Some("numerical"));
        err(r#"{"op":"zeta","zeros":201}"#);
        err(r#"{"op":"zeta","zeros":3,"psi":{"orders":[4]}}"#);
        err(r#"{"op":"zeta","psi":{"to":501}}"#);
    }

    #[test]
    fn ramanujan_tasks_are_exact() {
        let r = ok(r#"{"op":"number","task":"partitions","n":100}"#);
        assert_eq!(
            arr(r.get("counts").unwrap())[100].as_f64(),
            Some(190569292.0)
        );
        assert!(r.get("list").is_none());
        let r = ok(r#"{"op":"number","task":"partitions","n":5}"#);
        assert_eq!(arr(r.get("list").unwrap()).len(), 7);
        let r = ok(r#"{"op":"number","task":"taxicab","limit":5000}"#);
        assert_eq!(r.get("total").unwrap().as_f64(), Some(2.0));
        let r = ok(r#"{"op":"number","task":"ramanujan-pi","terms":3,"places":40}"#);
        let p = arr(r.get("partials").unwrap());
        assert!(p[2].get("correct").unwrap().as_f64().unwrap() >= 22.0);
        assert_eq!(r.get("evidence").unwrap().as_str(), Some("exact"));
        err(r#"{"op":"number","task":"partitions","n":1001}"#);
    }

    #[test]
    fn erf_evaluates_and_differentiates() {
        let r = ok(r#"{"op":"evaluate","expr":"erf(1)"}"#);
        let v = r
            .get("value")
            .and_then(Json::as_f64)
            .unwrap_or_else(|| panic!("{r}"));
        assert!((v - 0.8427007929497149).abs() < 1e-13);
        let r = ok(r#"{"op":"derive","expr":"erf(x)","var":"x"}"#);
        assert!(text(&r, "derivative").contains("e^"), "{r}");
    }

    #[test]
    fn evaluate_names_a_variable_with_no_value() {
        for (req, missing) in [
            (r#"{"op":"evaluate","expr":"x+1"}"#, "x"),
            (r#"{"op":"evaluate","expr":"a+b","env":{"b":1}}"#, "a"),
            (r#"{"op":"evaluate","expr":"a+b","env":{"a":1}}"#, "b"),
        ] {
            let r = handle(req);
            assert!(r.contains(&format!("Give a value for {missing}")), "{r}");
        }
    }
}
