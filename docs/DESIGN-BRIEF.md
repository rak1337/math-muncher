# One More Dimension — product inventory and UI design brief

Prepared 26 October 2026 from current source and repository documentation. This is a source audit, not a new end-to-end certification. The product is a local prototype with multiple generations of interface. Do not mistake the newest landing page for its complete feature set.

## Purpose

An interactive mathematics environment where people enter expressions, manipulate parameters, inspect geometry, compare functions and carry experiments into calculus, complex analysis and number theory. Serve curious explorers, students, artists interested in mathematical form, and researchers doing bounded computational experiments. Research ambition does not mean it solves open problems or replaces a complete CAS/proof assistant.

Name: One More Dimension. Repository: https://github.com/rak1337/one-more-dimension. Stack: React/TypeScript/Vite; MathJS; KaTeX; Canvas 2D and Three.js; Web Workers; a small Rust/WASM domain-colouring kernel; local Python/SymPy service. Frontend localhost:5177, symbolic service localhost:5178. No account required. A native desktop application remains a proposal.

## Current implementation inventory

| Area | Implemented | Important boundary |
| --- | --- | --- |
| Real functions | Equation input, parameter sliders, plotted components, curated interpretations and presets in existing function tools | Not a universal semantic explanation engine; new Space input is a separate restricted path |
| Comparison | Up to four expressions, independent parameters, shared inspection cursor | Existing workspace; not integrated into the new landing canvas |
| Derivatives | Symbolic derivative and moving tangent/slope exploration | Restricted supported expressions; no universal symbolic solver |
| Integrals | Signed finite-interval numerical area exploration; symbolic integration also available in Research | No general improper/singular numerical integration guarantee |
| Vectors/matrices | 2D vectors, 2×2 transformations, determinant, transformed grid | General matrix decompositions/tensors are not implemented |
| Dimensional Space | Shared 1–12D objects, plane rotations, projections, hidden-axis slice controls, presets, orbit/pan/zoom, parallel coordinates, pairwise scatter views, tour/freeze | Full dimensional specification is incomplete; see below |
| Parametric curves | Separate Fold editor with 1–12 coordinate expressions and bounded parameter interval | Not a unified parametric surface engine |
| Symbolic research | Simplify, factor, expand, differentiate, integrate, solve, numerical evaluation; real/complex domain and assumptions; result/method/warnings | Restricted input and bounded local SymPy jobs; no formal proof verification or general LaTeX parser |
| Complex/implicit research | Complex domain colouring, phase/magnitude inspection, sampled zero/pole investigation, implicit planar curves | Numerical sampling may miss features; separate from Space |
| Contours | Circular contour integration, orientation, N/2N comparison, normalized residue interpretation, radius sweeps, cancellation, saved settings | No certified error bound, singularity detection or residue-theorem hypothesis checker |
| Number theory | Exact bounded BigInt GCD/Bézout, modular inverse/power, generalized two-congruence CRT; step playback for first three | Not a general analytic number theory research engine |
| Animation | Editable 2D curves/projected 3D scalar surfaces using x/y/t and parameter a; playback/scrub/speed/viewing angle; snapshots | Bounded samples; not arbitrary mathematical animation or physics |
| Formula scan | Upload/camera, crop/rotate, locally served Tesseract OCR, editable review and plotting handoff | Printed-text recognition; not reliable handwriting or structured equation OCR |
| Learning tools | Searchable topic/prerequisite map, unit circle, exact bounded fractions, two-dice probability/conditioning | Planned topic entries are not working lessons; not complete school-to-PhD coverage |
| Physics | Fixed-step RK4 oscillator, nonlinear pendulum, fixed-centre Newtonian orbit; playback, phase/energy readouts; legacy spring/projectile examples and stylized black-hole scene | Fixed models only. No general ODE/PDE solver, relativity engine, ray-traced black hole or programmable physics engine |
| Experiments | Research history (last 20), titles/notes, LaTeX copy, validated JSON import/export; separate animation/contour snapshots | No general cross-tool project document, cloud sync or collaboration |
| Privacy | Local photo processing and localhost symbolic service; password-encrypted AES-GCM exports | Browser history remains plaintext; client-side code/public visuals cannot be protected from copying by encryption |

### Dimensional coverage in the new Space workspace

- 1D: number line, sine mapping connectors, prime gaps. Interval/inequality editing and moving mapping ticks remain planned.
- 2D: y=f(x), rose and Lissajous presets, pan/zoom. General parametric/polar input, vector fields and conformal grid warping are not unified here.
- 3D: z=f(x,y), torus/saddle/sinc/sphere presets, orbit damping and plane rotation. General parametric surfaces, marching cubes and vector fields remain planned.
- 4D: tesseract, Clifford torus, unit-sphere cross-sections, rotations in coordinate planes, axis-aligned cube/sphere/ball slices. Colour-as-w, time-as-w and simultaneous hidden-plane dials remain planned.
- 5D: penteract, regular 5-simplex, sphere slices with two hidden coordinates. Gaussian slices, colour/size encoding and slice contact sheets remain planned.
- nD: up to 12 dimensions; n-cube/simplex/cross-polytope/sphere/ball; parallel range highlighting, pairwise scatter expansion, orthonormal projection tour/freeze, unit-ball volume readout. General n-variable function slices/gradients/partial bars, direct brushing, volume curve and distance-concentration lab remain planned.
- Input dimension detection occurs on submission, not continuously while typing. The current transition is not a true geometric unfolding morph.
- Higher-dimensional content must always identify its projection/slice/encoding. Samples are not proofs. No guaranteed 60fps or universal equation coverage.

## The design problem

The UI has accumulated unrelated shells and layers. Users must not encounter one polished advertisement followed by an unrelated old editor. The chosen design must extend from the first equation to controls, comparisons, calculus, errors, inspection and research results.

Latest user feedback: all previous concepts felt too similar and poor; Specimen alone has partial promise, rated about 5/10. The user wants a personally accepted 9/10, not an agent-assigned rating. Do not recycle the same rectangular graph, heading and button row with palette swaps.

Established preferences:
- Keep a horizontal main menu; integrate the small brand into it.
- Mathematics should provide the beauty: geometry, trajectories, transformations and dimensional relationships.
- Sparse star-like dots are welcome when restrained; generic galaxy wallpaper is not required.
- Large, meaningful visual space, readable equations, refined spacing and discoverable controls.
- Cut taglines/helper text/secondary labels if layout can communicate the meaning. Keep mathematical labels and necessary limitations.
- Design the active working state, not just a homepage. No fake buttons, fictitious metrics, decorative scientific gibberish or unsupported claims.
- Functions first, derivatives second, integrals third. Physics and broad feature expansion wait.

## UI requirements for the chosen direction

### Primary Functions screen

1. Horizontal navigation with compact brand and access to Functions, Derivatives, Integrals; secondary destinations may sit in a clearly labelled tool menu.
2. A real equation editor with a legible applied formula; visible submit action, inline error and clear draft/applied distinction.
3. Live plot as the dominant element. Pan/zoom/orbit/reset and selected-point inspection must be discoverable without a wall of controls.
4. 1D · 2D · 3D · 4D · 5D · nD selection; n input limited to 12. Preserve the distinction between input-space dimensions and plotted output.
5. Parameter sliders with names, current values and sensible ranges where supported. Selecting controls should visibly relate to the plotted object.
6. Presets as a compact visual or text collection, not marketing feature cards.
7. Quiet projection/slice caption for higher dimensions; expose hidden-axis values when slicing.
8. Optional inspector for rotation planes, projection mode, samples and numerical limits. It must not dominate the default state.
9. A clear route to compare, scan and the research workbench; do not imply they already share one unified canvas.

### Required design states

- Desktop populated Functions screen with equation, graph and useful controls.
- Equation-editing and parameter-adjustment states.
- Two-function comparison with a shared coordinate inspection point.
- Derivative state showing curve and tangent; integral state showing bounds and signed area.
- Higher-dimensional projection with at least one hidden-axis control and an honest caption.
- Mobile composition around 390 CSS px; do not shrink the desktop wholesale.
- Syntax error, undefined/singular samples, loading/cancellation and empty slice states.
- Keyboard focus, readable contrast, adequate targets and reduced-motion behaviour.

Prototype existing capabilities first. A conceptual enhancement may appear only if clearly labelled proposed in the design handoff. Do not accidentally commit to building every feature while exploring appearance.

## New structural directions to explore

### A. The mathematical mobile

A kinetic sculpture suspended in an open field. Equation and active parameters attach to the object with sparse callouts. Selecting a term pulls its corresponding control into focus. Geometry occupies the centre; navigation is peripheral. No permanent graph card or large promotional title. Distinctive feature: spatially connected controls, not a sidebar.

### B. The transformation ribbon

A horizontal chain of working mathematical states: f(x), f′(x), integral, or a changed parameter. Each state has a live compact figure; the selected state expands into the main canvas. Changes propagate only along explicit mathematical relationships. Distinctive feature: the relationship between views is the interface, not independent dashboard tiles. Linked calculus chains are proposed; current separate tools supply the underlying capabilities.

### C. The mathematical light table

Functions are translucent plotting sheets sharing a coordinate system. Lift/isolate a sheet, align origins and compare intersections; a precise equation strip identifies every layer. A single comparison lens reveals values at the same x. Distinctive feature: spatial layering and direct comparison. Layer gestures are proposed; existing four-formula comparison provides the baseline.

### D. The dimensional aperture

A large plane visibly intersects a higher-dimensional object's 3D representation. A hidden-axis slider moves the section; neighbouring projections explain the relationship. The equation and current slice values live on the aperture's rim or adjacent rail. Distinctive feature: the act of slicing is the visual centre. Only implemented sphere/ball/cube axis slices should be presented as working; richer manifolds remain conceptual.

Prefer 3 strong, visibly different proposals over 5 superficial reskins. Preserve the user's ability to pick before applying a direction across all tools.

## Copy-ready prompt for GPT Image

Design a high-fidelity desktop UI for “One More Dimension”, a real interactive mathematics workspace, not a SaaS marketing website. Its users are curious explorers, mathematical artists and researchers. The screen must depict an active experiment, not a hero slogan. Show a substantial, mathematically plausible live visualization, a readable equation editor, compact horizontal navigation with integrated logo, dimension selection 1D/2D/3D/4D/5D/nD, a few well-labelled controls and precise mathematical annotations. Include an honest “projection” or “slice” caption for content above 3D.

Create a genuinely distinct composition using ONE of these ideas: (A) kinetic mathematical sculpture with spatially attached controls, (B) a ribbon of linked mathematical transformations, (C) a mathematical light table with layered functions, or (D) a dimensional aperture showing an interactive section. Choose layout, type, material, colour and hierarchy around that idea. Do not reuse a generic dashboard with a boxed graph and change its colours. The art must arise from the mathematics and interaction. No giant taglines, feature-card grid, decorative spaceship, galaxy wallpaper, invented research metrics or meaningless symbols. Sparse stars are optional. Keep the interface buildable and readable.

Use a concrete example such as y = a*sin(b*x), comparing sin(x) and cos(x), or a unit 3-sphere slice x²+y²+z² = 1−w² with w=0.4. Do not label a 3D wireframe as literally drawing 4D. Render a complete 1440×1000 desktop composition with crisp controls. In a second image, show the same design during equation editing or on mobile so the design is not merely a static poster. Treat proposed interactions as concept mockups, not claims of existing functionality.

## Copy-ready prompt for Claude / a UI designer

You are designing One More Dimension, an existing React/TypeScript mathematics application. Read the attached DESIGN-BRIEF.md first. Produce three radically distinct, interactive design prototypes based on the new structural directions in the brief. Do not create palette-only variants. Each concept must have different information architecture, plot/control relationships, type scale and interaction emphasis. Explain each in one paragraph, then make the prototypes inspectable.

Preserve current mathematical calculations and domain restrictions. Reuse the existing SpaceWorkspace/engine, Canvas/Three rendering and supported tools where appropriate; isolate design shells so a switch can preserve equation state. Do not introduce fake scientific results. Differentiate implemented controls from concept-only interactions. Do not add backend services or implement new mathematics as incidental design work.

Prioritize Functions, then show how the chosen visual language extends to derivatives, integrals and comparison. Include populated, editing, error, hidden-axis and mobile states. Keep horizontal navigation and compact brand. Large mathematical visuals must remain interactive rather than screenshots. Ensure keyboard access, readable contrast and reduced motion. Inspect screenshots and fix collisions before declaring completion. The user decides the rating and chooses the direction; do not claim 9/10 yourself.

## Source pointers

- src/main.tsx: workspace navigation, existing function/calculus/comparison/vector UI.
- src/space/CosmicHome.tsx and design-gallery.css: current unaccepted design switcher.
- src/space/SpaceWorkspace.tsx, engine.ts, Viewport.tsx: shared dimensional environment.
- src/Fold.tsx: separate parametric coordinate editor.
- src/ResearchWorkbench.tsx, ResearchPlots.tsx, ContourExperiment.tsx, RadiusSweep.tsx: research tools.
- src/NumberTheory.tsx, ChineseRemainder.tsx: exact bounded integer tools.
- src/AnimationLab.tsx, Scanner.tsx, MathExplorer.tsx, PhysicsStudio.tsx: specialist tools.
- README.md, docs/dimensional-engine.md, docs/equation-coverage.md: broader inventory and limitations. Prefer source if historical documentation conflicts.
