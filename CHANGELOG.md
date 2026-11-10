# Changelog

## 0.1.0 — rebuild (November 2026)

- Replace the React/Python/OCR workspace with a Rust engine and two small apps. The previous app is preserved at tag `legacy-v1`.
- Engine (`omd-core`):
  - parser for everyday notation with spans on errors;
  - exact rational simplification;
  - symbolic derivatives;
  - Gauss–Kronrod integration with error estimates;
  - adaptive sampling with break detection;
  - roots and turning points;
  - an equivalence check that gives a witness;
  - reproducible Muncher rounds.
  - Every result is labelled exact, numerical or sampled.
- One versioned JSON protocol, reached three ways: a C-ABI WebAssembly bridge, the `omd` CLI and the typed `@omd/math-core` client.
- Dimensions:
  - a plot-first explorer with derivative overlay, draggable signed area, live parameter sliders and Play;
  - Follow pointer, keyboard pan and zoom, and shareable URL state.
- Muncher: an original timed tile game with Sums, Products, Fractions, Powers, Derivatives and Mixed modes, streak multipliers, three lives and a best score per mode.
- Shared Appearance package that keeps the four palettes and Quiet/Starfield.
- Per-app Cloudflare configuration and path-filtered deploy workflows.

## Legacy (before the rebuild)

The history of the previous React/Python workspace lives in Git at tag `legacy-v1`.
