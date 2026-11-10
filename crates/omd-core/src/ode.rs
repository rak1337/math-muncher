//! Systems of ordinary differential equations `x′ = f(t, x)` by classical Runge–Kutta 4
//! (numerical; local error O(dt⁵)). Integration stops early when a state becomes
//! non-finite or larger than `BLOWUP`, and says so.

use crate::eval::Program;

pub const BLOWUP: f64 = 1e12;

pub struct System {
    /// One rate program per state variable. Slots: `t`, the states, then parameters.
    pub rates: Vec<Program>,
    pub params: Vec<f64>,
}

pub enum Stop {
    Done,
    NonFinite,
    Blowup,
}

pub struct Run {
    /// Recorded states, `every` steps apart, the first being the initial state.
    pub states: Vec<Vec<f64>>,
    pub times: Vec<f64>,
    pub steps: usize,
    pub stop: Stop,
}

impl System {
    fn rate(&self, t: f64, x: &[f64], buf: &mut Vec<f64>, out: &mut [f64]) {
        buf.clear();
        buf.push(t);
        buf.extend_from_slice(x);
        buf.extend_from_slice(&self.params);
        for (o, p) in out.iter_mut().zip(&self.rates) {
            *o = p.eval(buf);
        }
    }

    pub fn run(&self, x0: &[f64], t0: f64, dt: f64, steps: usize, every: usize) -> Run {
        let n = x0.len();
        let every = every.max(1);
        let mut x = x0.to_vec();
        let mut t = t0;
        let (mut k1, mut k2, mut k3, mut k4) =
            (vec![0.0; n], vec![0.0; n], vec![0.0; n], vec![0.0; n]);
        let mut tmp = vec![0.0; n];
        let mut buf = Vec::with_capacity(1 + n + self.params.len());
        let mut run = Run {
            states: vec![x.clone()],
            times: vec![t],
            steps: 0,
            stop: Stop::Done,
        };
        for step in 1..=steps {
            self.rate(t, &x, &mut buf, &mut k1);
            for i in 0..n {
                tmp[i] = x[i] + dt / 2.0 * k1[i];
            }
            self.rate(t + dt / 2.0, &tmp, &mut buf, &mut k2);
            for i in 0..n {
                tmp[i] = x[i] + dt / 2.0 * k2[i];
            }
            self.rate(t + dt / 2.0, &tmp, &mut buf, &mut k3);
            for i in 0..n {
                tmp[i] = x[i] + dt * k3[i];
            }
            self.rate(t + dt, &tmp, &mut buf, &mut k4);
            for i in 0..n {
                x[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);
            }
            t = t0 + dt * step as f64;
            run.steps = step;
            if x.iter().any(|v| !v.is_finite()) {
                run.stop = Stop::NonFinite;
                break;
            }
            if x.iter().any(|v| v.abs() > BLOWUP) {
                run.stop = Stop::Blowup;
                run.states.push(x.clone());
                run.times.push(t);
                break;
            }
            if step % every == 0 {
                run.states.push(x.clone());
                run.times.push(t);
            }
        }
        run
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::parse;

    #[test]
    fn harmonic_oscillator_conserves_energy() {
        let slots: Vec<String> = ["t", "x", "v"].map(String::from).to_vec();
        let sys = System {
            rates: vec![
                Program::compile(&parse("v").unwrap(), &slots).unwrap(),
                Program::compile(&parse("-x").unwrap(), &slots).unwrap(),
            ],
            params: vec![],
        };
        let run = sys.run(&[1.0, 0.0], 0.0, 0.01, 10_000, 100);
        let last = run.states.last().unwrap();
        let energy = last[0] * last[0] + last[1] * last[1];
        assert!((energy - 1.0).abs() < 1e-8, "{energy}");
        // After t = 100, x = cos(100).
        assert!((last[0] - 100f64.cos()).abs() < 1e-6);
        let blow = System {
            rates: vec![Program::compile(&parse("x^2").unwrap(), &slots).unwrap()],
            params: vec![],
        };
        assert!(matches!(
            blow.run(&[1.0], 0.0, 0.01, 1000, 1).stop,
            Stop::Blowup | Stop::NonFinite
        ));
    }
}
