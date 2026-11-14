//! `zoom`: limits seen through a microscope. Each kind fixes a point, then samples a
//! stack of windows that shrink geometrically around it, scaled so the picture keeps
//! its size. Smooth curves straighten into their tangents, which is what L'Hôpital's
//! rule, the chain rule and Newton's method all rest on.
//!
//! Formulas and values at the point are exact when the simplifier leaves no floats;
//! verdicts read from the shrinking windows are `sampled`.

use crate::calculus::derivative;
use crate::error::{Error, Result};
use crate::eval::Program;
use crate::explore::{compiled, count, pair, rational_of, rounded};
use crate::expr::Expr;
use crate::json::Json;
use crate::print::to_text;
use crate::protocol::{env, expr, formatted, num_or, valid_var, var};
use crate::simplify::simplify;

/// Rounds of L'Hôpital's rule before giving up on a 0/0.
pub const MAX_ROUNDS: usize = 6;
/// Longest derivative, printed, before the engine stops differentiating.
const MAX_CHARS: usize = 1600;
/// Values returned across every window of one request.
const MAX_VALUES: usize = 40_000;
/// A value this small at the point counts as zero when it is not exact.
const ZERO: f64 = 1e-10;

struct Fun {
    p: Program,
    vals: Vec<f64>,
}

impl Fun {
    fn new(e: &Expr, v: &str, env: &[(String, f64)]) -> Result<Fun> {
        let (p, vals) = compiled(e, &[v.to_string()], env)?;
        Ok(Fun { p, vals })
    }
    fn at(&mut self, x: f64) -> f64 {
        self.p.eval_at(&mut self.vals, 0, x)
    }
}

/// No variables and no floats: the simplifier's answer is the exact value.
fn exact(e: &Expr) -> bool {
    match e {
        Expr::Var(_) | Expr::Float(_) => false,
        Expr::Rat(_) | Expr::Const(_) => true,
        Expr::Add(xs) | Expr::Mul(xs) => xs.iter().all(exact),
        Expr::Pow(b, x) => exact(b) && exact(x),
        Expr::Func(_, a) => exact(a),
    }
}

fn next(e: &Expr, v: &str) -> Result<Expr> {
    let d = simplify(&derivative(e, v));
    if to_text(&d).chars().count() > MAX_CHARS {
        return Err(Error::budget("The derivatives grew too long to follow"));
    }
    Ok(d)
}

/// A value at the point: the number, and the exact form when there is one.
struct Value {
    n: f64,
    exact: Option<Expr>,
}

impl Value {
    fn is_zero(&self) -> bool {
        match &self.exact {
            Some(e) => e.is_zero(),
            None => self.n.abs() <= ZERO,
        }
    }
    fn json(&self) -> Json {
        Json::obj()
            .set("value", self.n.is_finite().then_some(self.n))
            .set("exact", self.exact.as_ref().map(formatted))
            .build()
    }
}

struct Ctx {
    v: String,
    env: Vec<(String, f64)>,
    at: f64,
    at_expr: Expr,
}

impl Ctx {
    fn new(req: &Json, v: String, key: &str) -> Result<Ctx> {
        let at = num_or(req, key, 0.0)?;
        if at.abs() > 1e6 {
            return Err(Error::invalid(format!("\"{key}\" must be within ±10⁶")));
        }
        let at_expr = rational_of(at).map(Expr::Rat).unwrap_or(Expr::Float(at));
        Ok(Ctx {
            v,
            env: env(req)?,
            at,
            at_expr,
        })
    }

    fn fun(&self, e: &Expr) -> Result<Fun> {
        Fun::new(e, &self.v, &self.env)
    }

    /// `e` at `point`, exact when the point and the parameters are rationals.
    fn value_at(&self, e: &Expr, point: &Expr, x: f64) -> Result<Value> {
        let mut fixed = e.clone();
        for (k, x) in &self.env {
            if *k != self.v
                && let Some(q) = rational_of(*x)
            {
                fixed = fixed.substitute(k, &Expr::Rat(q));
            }
        }
        let n = self.fun(e)?.at(x);
        let s = simplify(&fixed.substitute(&self.v, point));
        let exact = (n.is_finite() && exact(&s)).then_some(s);
        Ok(Value { n, exact })
    }

    fn value(&self, e: &Expr) -> Result<Value> {
        self.value_at(e, &self.at_expr, self.at)
    }
}

fn span(req: &Json) -> Result<f64> {
    let s = num_or(req, "span", 1.0)?;
    if !(1e-6..=1e6).contains(&s) {
        return Err(Error::invalid("\"span\" must be from 10⁻⁶ to 10⁶"));
    }
    Ok(s)
}

/// `count` windows from `span` down to `span · 10^(−decades)`, evenly in log scale.
fn scales(span: f64, decades: f64, count: usize) -> Vec<f64> {
    (0..count)
        .map(|j| span * 10f64.powf(-decades * j as f64 / (count - 1) as f64))
        .collect()
}

/// Midpoints of `n` equal cells of −1…1, so the point itself is never sampled.
fn cells(n: usize) -> Vec<f64> {
    (0..n)
        .map(|i| -1.0 + (2 * i + 1) as f64 / n as f64)
        .collect()
}

fn budget(levels: usize, n: usize, curves: usize) -> Result<()> {
    if levels * n * curves > MAX_VALUES {
        return Err(Error::budget(format!(
            "A zoom returns at most {MAX_VALUES} values"
        )));
    }
    Ok(())
}

fn factorial(k: usize) -> f64 {
    (1..=k).map(|i| i as f64).product()
}

fn sign(v: f64) -> f64 {
    if v > 0.0 {
        1.0
    } else if v < 0.0 {
        -1.0
    } else {
        0.0
    }
}

pub fn zoom(req: &Json) -> Result<Json> {
    match req.get("kind").and_then(Json::as_str).unwrap_or("ratio") {
        "ratio" => ratio(req),
        "straight" => straight(req),
        "squeeze" => squeeze(req),
        "chain" => chain(req),
        "newton" => newton(req),
        _ => Err(Error::invalid(
            "\"kind\" must be ratio, straight, squeeze, chain or newton",
        )),
    }
}

// ---------- ratio: L'Hôpital's rule ----------

fn ratio(req: &Json) -> Result<Json> {
    let c = Ctx::new(req, var(req)?, "at")?;
    let f0 = simplify(&expr(req, "f")?);
    let g0 = simplify(&expr(req, "g")?);
    let span = span(req)?;
    let levels = count(req, "levels", 64, 2, 96)?;
    let n = count(req, "samples", 120, 8, 240)?;
    budget(levels, n, 2)?;

    let (mut f, mut g) = (f0.clone(), g0.clone());
    let mut steps = Vec::new();
    let mut found = None;
    for k in 0..=MAX_ROUNDS {
        if k > 0 {
            f = next(&f, &c.v)?;
            g = next(&g, &c.v)?;
        }
        let (fa, ga) = (c.value(&f)?, c.value(&g)?);
        steps.push(
            Json::obj()
                .set("round", k)
                .set("f", formatted(&f))
                .set("g", formatted(&g))
                .set("fAt", fa.json())
                .set("gAt", ga.json())
                .build(),
        );
        if !fa.n.is_finite() || !ga.n.is_finite() {
            return Err(Error::undefined(if k == 0 {
                format!(
                    "f or g is undefined at {} = {}, so f/g is not 0/0 there",
                    c.v, c.at
                )
            } else {
                format!(
                    "After {k} round{} the derivatives are undefined at {} = {}, so the rule cannot go on",
                    if k == 1 { "" } else { "s" },
                    c.v,
                    c.at
                )
            }));
        }
        if fa.is_zero() && ga.is_zero() {
            continue;
        }
        found = Some((k, fa, ga));
        break;
    }
    let Some((order, fa, ga)) = found else {
        return Err(Error::undefined(format!(
            "Still 0/0 after {MAX_ROUNDS} rounds of L'Hôpital's rule"
        )));
    };

    let form = match (order, ga.is_zero()) {
        (0, false) => "direct",
        (0, true) => "pole",
        _ => "indeterminate",
    };
    // Both curves are divided by s^order, so they keep their size and the ratio is unchanged.
    let decades = if order <= 1 {
        6.0
    } else {
        (9.0 / order as f64).min(6.0)
    };
    let ss = scales(span, decades, levels);
    let us = cells(n);
    let (mut ff, mut gg) = (c.fun(&f0)?, c.fun(&g0)?);
    let (mut fs, mut gs) = (
        Vec::with_capacity(levels * n),
        Vec::with_capacity(levels * n),
    );
    let (mut left, mut right) = (Vec::with_capacity(levels), Vec::with_capacity(levels));
    for &s in &ss {
        let k = s.powi(order as i32);
        for &u in &us {
            let x = c.at + s * u;
            fs.push(ff.at(x) / k);
            gs.push(gg.at(x) / k);
        }
        left.push(ff.at(c.at - s) / gg.at(c.at - s));
        right.push(ff.at(c.at + s) / gg.at(c.at + s));
    }

    let limit = if ga.is_zero() {
        // f^(k)(a) ≠ 0 = g^(k)(a): the ratio blows up; its signs are read from the windows.
        let (l, r) = (left[levels - 1], right[levels - 1]);
        Json::obj()
            .set("kind", "infinite")
            .set("left", sign(l))
            .set("right", sign(r))
            .set("evidence", "sampled")
            .build()
    } else {
        let value = fa.n / ga.n;
        let ex = match (&fa.exact, &ga.exact) {
            (Some(a), Some(b)) => Some(simplify(&Expr::Mul(vec![
                a.clone(),
                Expr::recip(b.clone()),
            ]))),
            _ => None,
        };
        let evidence = if ex.is_some() { "exact" } else { "numerical" };
        Json::obj()
            .set("kind", "finite")
            .set("value", value)
            .set("exact", ex.as_ref().map(formatted))
            .set("evidence", evidence)
            .build()
    };
    let lead = |v: &Value| v.n / factorial(order);

    Ok(Json::obj()
        .set("form", form)
        .set("order", order)
        .set("steps", steps)
        .set("limit", limit)
        .set("lead", vec![Json::Num(lead(&fa)), Json::Num(lead(&ga))])
        .set("scales", rounded(ss, 8))
        .set("samples", n)
        .set("f", rounded(fs, 7))
        .set("g", rounded(gs, 7))
        .set("left", Json::Arr(left.into_iter().map(Json::Num).collect()))
        .set(
            "right",
            Json::Arr(right.into_iter().map(Json::Num).collect()),
        )
        .set("evidence", "exact")
        .set("valuesEvidence", "sampled")
        .build())
}

// ---------- straight: local linearity ----------

fn settled(xs: &[f64]) -> bool {
    let last = xs[xs.len() - 1];
    last.is_finite()
        && xs
            .iter()
            .all(|v| (v - last).abs() <= 1e-4 * (1.0 + last.abs()))
}

fn straight(req: &Json) -> Result<Json> {
    let c = Ctx::new(req, var(req)?, "at")?;
    let f0 = simplify(&expr(req, "f")?);
    let span = span(req)?;
    let levels = count(req, "levels", 72, 8, 96)?;
    let n = count(req, "samples", 120, 8, 240)?;
    budget(levels, n, 1)?;
    let mut ff = c.fun(&f0)?;
    let fa = ff.at(c.at);
    if !fa.is_finite() {
        return Err(Error::undefined(format!(
            "f is undefined at {} = {}",
            c.v, c.at
        )));
    }
    let ss = scales(span, 8.0, levels);
    let us = cells(n);
    let mut ys = Vec::with_capacity(levels * n);
    let (mut left, mut right) = (Vec::with_capacity(levels), Vec::with_capacity(levels));
    for &s in &ss {
        for &u in &us {
            ys.push((ff.at(c.at + s * u) - fa) / s);
        }
        right.push((ff.at(c.at + s) - fa) / s);
        left.push((fa - ff.at(c.at - s)) / s);
    }
    let d = next(&f0, &c.v)?;
    let dv = c.value(&d)?;

    let tail = levels.min(8);
    let (lt, rt) = (&left[levels - tail..], &right[levels - tail..]);
    let (l, r) = (lt[tail - 1], rt[tail - 1]);
    // A cusp: the secant slopes run away, by a thousandfold, steadily through the tail.
    let grows = |xs: &[f64]| {
        let tail = &xs[levels - tail..];
        let b = xs[levels - 1].abs();
        b.is_finite()
            && b > 1e3 * (1.0 + xs[0].abs())
            && tail.windows(2).all(|w| w[1].abs() > w[0].abs())
    };
    // A jump: one side's step f(a ± s) − f(a) does not shrink with s.
    let step = |j: usize| left[j].abs().max(right[j].abs()) * ss[j];
    let (mid, end) = (step(levels / 2), step(levels - 1));
    let verdict = if end.is_finite() && end > 1e-6 * (1.0 + fa.abs()) && end > 0.5 * mid {
        "jump"
    } else if settled(lt) && settled(rt) {
        if (l - r).abs() <= 1e-4 * (1.0 + l.abs().max(r.abs())) {
            "smooth"
        } else {
            "corner"
        }
    } else if grows(&left) || grows(&right) {
        "vertical"
    } else {
        "unsettled"
    };
    let slope = (verdict == "smooth").then(|| (l + r) / 2.0);
    // The formula's value is trusted only where the windows agree with it: d|x|/dx at 0
    // prints as sign(0) = 0, which the corner refutes.
    let exact_slope = slope.and_then(|m| {
        dv.exact
            .as_ref()
            .filter(|_| (dv.n - m).abs() <= 1e-4 * (1.0 + m.abs()))
            .map(formatted)
    });

    Ok(Json::obj()
        .set("fAt", fa)
        .set("derivative", formatted(&d))
        .set("verdict", verdict)
        .set("slope", slope)
        .set("exact", exact_slope)
        .set("scales", rounded(ss, 8))
        .set("samples", n)
        .set("y", rounded(ys, 7))
        .set("left", Json::Arr(left.into_iter().map(Json::Num).collect()))
        .set(
            "right",
            Json::Arr(right.into_iter().map(Json::Num).collect()),
        )
        .set("evidence", "sampled")
        .build())
}

// ---------- squeeze ----------

fn squeeze(req: &Json) -> Result<Json> {
    let c = Ctx::new(req, var(req)?, "at")?;
    let lo = simplify(&expr(req, "lower")?);
    let f0 = simplify(&expr(req, "f")?);
    let hi = simplify(&expr(req, "upper")?);
    let span = span(req)?;
    let levels = count(req, "levels", 64, 2, 96)?;
    let n = count(req, "samples", 120, 8, 240)?;
    budget(levels, n, 3)?;

    let (la, ha) = (c.value(&lo)?, c.value(&hi)?);
    let meet =
        la.n.is_finite() && ha.n.is_finite() && (la.n - ha.n).abs() <= 1e-12 * (1.0 + la.n.abs());
    let exact_meet = match (&la.exact, &ha.exact) {
        (Some(a), Some(b)) => {
            simplify(&Expr::Add(vec![a.clone(), Expr::negated(b.clone())])).is_zero()
        }
        _ => false,
    };
    let centre = if meet { la.n } else { (la.n + ha.n) / 2.0 };

    // Three decades: deeper, rounding in f (such as 1 − cos x) outgrows the gap it must fit in.
    let ss = scales(span, 3.0, levels);
    let us = cells(n);
    let mut fns = [c.fun(&lo)?, c.fun(&f0)?, c.fun(&hi)?];
    let mut curves: [Vec<f64>; 3] = Default::default();
    let mut heights = Vec::with_capacity(levels);
    let mut gaps = Vec::with_capacity(levels);
    let mut outside = 0usize;
    let mut row = [vec![0.0; n], vec![0.0; n], vec![0.0; n]];
    for &s in &ss {
        let mut h = 0f64;
        let mut gap = 0f64;
        for (i, &u) in us.iter().enumerate() {
            let x = c.at + s * u;
            for (k, fun) in fns.iter_mut().enumerate() {
                let v = fun.at(x);
                row[k][i] = v;
                if v.is_finite() {
                    h = h.max((v - centre).abs());
                }
            }
            let tol = 1e-9 * (1.0 + row[1][i].abs());
            if row[1][i] < row[0][i] - tol || row[1][i] > row[2][i] + tol {
                outside += 1;
            }
            gap = gap.max(row[2][i] - row[0][i]);
        }
        let h = if h > 0.0 { h } else { 1.0 };
        for k in 0..3 {
            curves[k].extend(row[k].iter().map(|v| (v - centre) / h));
        }
        heights.push(h);
        gaps.push(gap);
    }
    let [lc, fc, hc] = curves;
    let limit = meet.then(|| {
        Json::obj()
            .set("value", centre)
            .set(
                "exact",
                exact_meet.then(|| formatted(la.exact.as_ref().expect("exact"))),
            )
            .set("evidence", if exact_meet { "exact" } else { "numerical" })
            .build()
    });

    Ok(Json::obj()
        .set("lowerAt", la.json())
        .set("upperAt", ha.json())
        .set("limit", limit)
        .set("centre", centre)
        .set("outside", outside)
        .set("scales", rounded(ss, 8))
        .set("heights", rounded(heights, 8))
        .set("gaps", rounded(gaps, 8))
        .set("samples", n)
        .set("lower", rounded(lc, 6))
        .set("f", rounded(fc, 6))
        .set("upper", rounded(hc, 6))
        .set("evidence", "sampled")
        .build())
}

// ---------- chain ----------

fn chain(req: &Json) -> Result<Json> {
    let c = Ctx::new(req, var(req)?, "at")?;
    let inner = match req.get("inner") {
        None | Some(Json::Null) => "u".to_string(),
        Some(Json::Str(v)) if valid_var(v) && *v != c.v => v.clone(),
        _ => {
            return Err(Error::invalid(
                "\"inner\" must be a variable name other than \"var\"",
            ));
        }
    };
    let f = simplify(&expr(req, "f")?);
    let g = simplify(&expr(req, "g")?);
    if f.depends_on(&c.v) && c.v != inner {
        return Err(Error::invalid(format!(
            "Write the outer function in {inner}, not {}",
            c.v
        )));
    }
    let span = span(req)?;
    let levels = count(req, "levels", 64, 2, 96)?;
    let n = count(req, "samples", 41, 3, 241)?;
    budget(levels, n, 2)?;

    let b = c.value(&g)?;
    if !b.n.is_finite() {
        return Err(Error::undefined(format!(
            "g is undefined at {} = {}",
            c.v, c.at
        )));
    }
    let gd = next(&g, &c.v)?;
    let gp = c.value(&gd)?;
    // f' is taken in its own variable, then read at b = g(a), exactly when b is exact.
    let outer = Ctx {
        v: inner.clone(),
        env: c.env.clone(),
        at: b.n,
        at_expr: b.exact.clone().unwrap_or(Expr::Float(b.n)),
    };
    let fd = next(&f, &inner)?;
    let fb = outer.value(&f)?;
    let fp = outer.value(&fd)?;
    if !fb.n.is_finite() || !fp.n.is_finite() || !gp.n.is_finite() {
        return Err(Error::undefined(
            "A derivative is undefined at the point, so the chain rule does not apply there",
        ));
    }
    let h = simplify(&f.substitute(&inner, &g));
    let hd = next(&h, &c.v)?;
    let hp = c.value(&hd)?;
    let product = Value {
        n: fp.n * gp.n,
        exact: match (&fp.exact, &gp.exact) {
            (Some(a), Some(b)) => Some(simplify(&Expr::Mul(vec![a.clone(), b.clone()]))),
            _ => None,
        },
    };
    let agree = (product.n - hp.n).abs() <= 1e-9 * (1.0 + hp.n.abs());

    let ss = scales(span, 6.0, levels);
    let us: Vec<f64> = (0..n)
        .map(|i| -1.0 + 2.0 * i as f64 / (n - 1) as f64)
        .collect();
    let (mut gg, mut hh) = (c.fun(&g)?, c.fun(&h)?);
    let ha = hh.at(c.at);
    let (mut gs, mut hs) = (
        Vec::with_capacity(levels * n),
        Vec::with_capacity(levels * n),
    );
    for &s in &ss {
        for &u in &us {
            let x = c.at + s * u;
            gs.push((gg.at(x) - b.n) / s);
            hs.push((hh.at(x) - ha) / s);
        }
    }
    let evidence = if product.exact.is_some() && hp.exact.is_some() {
        "exact"
    } else {
        "numerical"
    };

    Ok(Json::obj()
        .set("inner", inner)
        .set("b", b.json())
        .set("fAtB", fb.json())
        .set("gPrime", gp.json())
        .set("fPrime", fp.json())
        .set("product", product.json())
        .set(
            "composite",
            Json::obj()
                .set("expr", formatted(&h))
                .set("derivative", formatted(&hd))
                .set("at", hp.json())
                .build(),
        )
        .set("formulas", vec![formatted(&gd), formatted(&fd)])
        .set("agree", agree)
        .set("scales", rounded(ss, 8))
        .set("samples", n)
        .set("g", rounded(gs, 7))
        .set("h", rounded(hs, 7))
        .set("evidence", evidence)
        .set("valuesEvidence", "sampled")
        .build())
}

// ---------- newton ----------

fn newton(req: &Json) -> Result<Json> {
    let c = Ctx::new(req, var(req)?, "start")?;
    let f = simplify(&expr(req, "f")?);
    let steps = count(req, "steps", 12, 1, 40)?;
    let (from, to) = pair(req, "range")?;
    if from >= to || to - from > 1e6 {
        return Err(Error::invalid(
            "\"range\" must be increasing and at most 10⁶ wide",
        ));
    }
    let n = count(req, "samples", 400, 8, 2000)?;
    let d = next(&f, &c.v)?;
    let (mut ff, mut dd) = (c.fun(&f)?, c.fun(&d)?);

    let mut xs = vec![c.at];
    let mut fxs = Vec::new();
    let mut dxs = Vec::new();
    let mut status = "steps";
    for _ in 0..=steps {
        let x = xs[xs.len() - 1];
        let (fx, dx) = (ff.at(x), dd.at(x));
        fxs.push(fx);
        dxs.push(dx);
        if !fx.is_finite() || !dx.is_finite() {
            status = "undefined";
            break;
        }
        if fx == 0.0 {
            status = "converged";
            break;
        }
        if xs.len() > steps {
            break;
        }
        if dx == 0.0 {
            status = "flat";
            break;
        }
        let x1 = x - fx / dx;
        if !x1.is_finite() || x1.abs() > 1e12 {
            status = "escaped";
            break;
        }
        let k = xs.len();
        let settled = (x1 - x).abs() <= 4e-16 * (1.0 + x.abs());
        xs.push(x1);
        if settled {
            fxs.push(ff.at(x1));
            dxs.push(dd.at(x1));
            status = "converged";
            break;
        }
        if k >= 2 && (x1 - xs[k - 2]).abs() <= 1e-9 * (1.0 + x1.abs()) && (x1 - x).abs() > 1e-6 {
            fxs.push(ff.at(x1));
            dxs.push(dd.at(x1));
            status = "cycle";
            break;
        }
    }
    let root = (status == "converged").then(|| xs[xs.len() - 1]);
    let curve: Vec<f64> = (0..n)
        .map(|i| ff.at(from + (to - from) * i as f64 / (n - 1) as f64))
        .collect();

    Ok(Json::obj()
        .set("derivative", formatted(&d))
        .set("x", Json::Arr(xs.into_iter().map(Json::Num).collect()))
        .set("fx", Json::Arr(fxs.into_iter().map(Json::Num).collect()))
        .set("dfx", Json::Arr(dxs.into_iter().map(Json::Num).collect()))
        .set("status", status)
        .set("root", root)
        .set("curve", rounded(curve, 7))
        .set("evidence", "numerical")
        .build())
}

#[cfg(test)]
mod tests {
    use crate::protocol::handle;

    fn ok(req: &str) -> String {
        let r = handle(req);
        assert!(r.starts_with("{\"ok\":true"), "{req} → {r}");
        r
    }

    #[test]
    fn lhopital_gives_pi_exactly() {
        let r =
            ok(r#"{"op":"zoom","f":"sin(pi(x - 1))","g":"ln x","at":1,"levels":4,"samples":8}"#);
        assert!(r.contains("\"form\":\"indeterminate\""), "{r}");
        assert!(r.contains("\"order\":1"));
        assert!(r.contains("\"exact\":{\"text\":\"pi\""), "{r}");
    }

    #[test]
    fn lhopital_goes_round_twice_and_stops_on_poles() {
        let r = ok(r#"{"op":"zoom","f":"1 - cos x","g":"x^2","levels":4,"samples":8}"#);
        assert!(
            r.contains("\"order\":2") && r.contains("\"text\":\"1/2\""),
            "{r}"
        );
        let r = ok(r#"{"op":"zoom","f":"cos x","g":"x","levels":4,"samples":8}"#);
        assert!(
            r.contains("\"form\":\"pole\"") && r.contains("\"left\":-1,\"right\":1"),
            "{r}"
        );
        let r = ok(r#"{"op":"zoom","f":"x^2 + 1","g":"x + 2","levels":4,"samples":8}"#);
        assert!(
            r.contains("\"form\":\"direct\"") && r.contains("\"text\":\"1/2\""),
            "{r}"
        );
        let r = handle(r#"{"op":"zoom","f":"ln x","g":"x","levels":4,"samples":8}"#);
        assert!(r.contains("\"kind\":\"undefined\""), "{r}");
    }

    #[test]
    fn straight_tells_smooth_from_corners_and_cusps() {
        let r = ok(r#"{"op":"zoom","kind":"straight","f":"sin x","levels":24,"samples":8}"#);
        assert!(
            r.contains("\"verdict\":\"smooth\"") && r.contains("\"exact\":{\"text\":\"1\""),
            "{r}"
        );
        let r = ok(r#"{"op":"zoom","kind":"straight","f":"abs(x)","levels":24,"samples":8}"#);
        assert!(
            r.contains("\"verdict\":\"corner\"") && r.contains("\"exact\":null"),
            "{r}"
        );
        let r = ok(r#"{"op":"zoom","kind":"straight","f":"sqrt(abs(x))","levels":24,"samples":8}"#);
        assert!(r.contains("\"verdict\":\"vertical\""), "{r}");
        let r = ok(r#"{"op":"zoom","kind":"straight","f":"floor(x)","levels":24,"samples":8}"#);
        assert!(r.contains("\"verdict\":\"jump\""), "{r}");
    }

    #[test]
    fn squeeze_pinches_sin_x_over_x() {
        let r = ok(
            r#"{"op":"zoom","kind":"squeeze","lower":"cos x","f":"sin(x)/x","upper":"1","levels":8,"samples":16}"#,
        );
        assert!(
            r.contains("\"outside\":0") && r.contains("\"evidence\":\"exact\""),
            "{r}"
        );
    }

    #[test]
    fn chain_multiplies_slopes() {
        let r = ok(
            r#"{"op":"zoom","kind":"chain","f":"sin u","g":"x^2","at":1,"levels":4,"samples":5}"#,
        );
        assert!(r.contains("\"agree\":true"), "{r}");
        assert!(
            r.contains("\"text\":\"2 cos(1)\"") || r.contains("cos(1)"),
            "{r}"
        );
    }

    #[test]
    fn newton_converges_cycles_and_flattens() {
        let r = ok(
            r#"{"op":"zoom","kind":"newton","f":"x^2 - 2","start":1,"range":[0,2],"samples":8}"#,
        );
        assert!(
            r.contains("\"status\":\"converged\"") && r.contains("1.414213562373095"),
            "{r}"
        );
        let r = ok(
            r#"{"op":"zoom","kind":"newton","f":"x^3 - 2x + 2","start":0,"range":[-2,2],"samples":8}"#,
        );
        assert!(r.contains("\"status\":\"cycle\""), "{r}");
        let r = ok(
            r#"{"op":"zoom","kind":"newton","f":"x^2 + 1","start":0,"range":[-2,2],"samples":8}"#,
        );
        assert!(r.contains("\"status\":\"flat\""), "{r}");
    }

    #[test]
    fn zoom_bounds_its_work() {
        let r = handle(r#"{"op":"zoom","f":"x","g":"x","levels":96,"samples":240,"span":1}"#);
        assert!(r.contains("\"ok\":false") && r.contains("budget"), "{r}");
        let r = handle(r#"{"op":"zoom","f":"x","g":"x","span":0}"#);
        assert!(r.contains("\"kind\":\"invalid\""), "{r}");
    }
}
