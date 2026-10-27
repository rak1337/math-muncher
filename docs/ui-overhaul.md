# UI/UX overhaul — approved flight deck

Started October 27, 2026. Goal: bring every existing workspace into the approved Research flight deck without losing functionality or mathematical honesty.

## Baseline

Preserve the current Functions composition. Plots receive the largest share of space. Use compact horizontal navigation with the SVG brand mark, a single Appearance menu, four existing palettes, Quiet and Starfield. Range and interaction controls share a desktop row and wrap deliberately on narrow screens. Playback uses one stable-width action toggle. Follow pointer is opt-in. Keep visible keyboard focus, meaningful accessible names, readable fixed-size plot labels, and reduced-motion support.

## Delivery sequence

- [x] Replace dotted-circle placeholder with the existing SVG mark; retain accessible branding when text hides on mobile.
- [ ] Extract shared navigation, palette/atmosphere tokens and control styles from the approved deck.
- [ ] Functions: preserve input, sampling, ranges and linked inspection; reconcile access to all existing function tools.
- [ ] Derivatives: apply the deck with working tangent, derivative and inspection controls.
- [ ] Integrals: apply the deck with bounds, signed area and numerical limitations.
- [ ] Linear algebra and dimensional views: shared shell, controls and honest projection/slice captions.
- [ ] Complex analysis, number theory and symbolic research: consistent editors, results and notebook workflows.
- [ ] Comparison, animation, scanner, learning and existing physics tools: same shell, preserve capabilities, no physics engine expansion.
- [ ] Verify desktop/mobile layout, keyboard access and representative real workflows across every workspace.
- [ ] User reviews overall visual consistency; record their acceptance rather than self-rating.

## Release gates

Commit working milestones with actual dates. Run relevant frontend tests and build; run backend tests when kernel behavior changes and report unavailable services honestly. Browser-check each migrated workspace, including navigation, controls, overflow and retained workflows. Add tests only for meaningful regressions/invariants. Keep HANDOFF.md current. Never replace functioning tools with cosmetic demonstrations or silently remove features.

## Next implementation

Shared shell and initial calculus layout are implemented; playback controls are shared across animation, physics and algorithm views. Remaining gates: live browser interaction/responsive verification, theme-state synchronization, individual research/scanner/learning and dimensional layouts, and final user review. Check HANDOFF.md for the precise browser state.
