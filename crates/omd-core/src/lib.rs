//! # omd-core
//!
//! A small, dependency-free mathematics engine: parse everyday notation, simplify with
//! exact rationals, differentiate symbolically, and compute bounded numerical results
//! (quadrature, adaptive sampling, roots and turning points) that say how they were obtained.
//!
//! Every public result carries its evidence level: `exact` (symbolic or rational
//! arithmetic), `numerical` (floating point with an error estimate) or `sampled`
//! (finitely many samples; features between samples can be missed).
//!
//! The [`protocol`] module exposes everything through one versioned JSON request/response
//! function, which is what the WebAssembly build and the `omd` CLI use.

pub mod antiderivative;
pub mod calculus;
pub mod chance;
pub mod complex;
pub mod equiv;
pub mod error;
pub mod eval;
pub mod explore;
pub mod expr;
pub mod field;
pub mod fractal;
pub mod gruntz;
pub mod json;
pub mod limit;
pub mod linalg;
pub mod morse;
pub mod muncher;
pub mod number;
pub mod ode;
pub mod parse;
pub mod plot;
pub mod polytope;
pub mod print;
pub mod protocol;
pub mod ramanujan;
pub mod random;
pub mod ratint;
pub mod rational;
pub mod series;
pub mod simplify;
pub mod wave;
pub mod zeta;
pub mod zoom;

pub use error::{Error, ErrorKind, Result};
pub use expr::Expr;
pub use parse::parse;
pub use simplify::{expand, simplify};

/// Engine version reported by the protocol.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
