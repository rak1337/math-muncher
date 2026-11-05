# UI/UX overhaul — approved flight deck

Started October 27, 2026. Goal: bring every existing workspace into the approved Research flight deck without losing functionality or mathematical honesty.

## Baseline

Preserve the current Functions composition. Plots receive the largest share of space. Use compact horizontal navigation with the SVG brand mark, a single Appearance menu, four existing palettes, Quiet and Starfield. Range and interaction controls share a desktop row and wrap deliberately on narrow screens. Playback uses one stable-width action toggle. Follow pointer is opt-in. Keep visible keyboard focus, meaningful accessible names, readable fixed-size plot labels, and reduced-motion support.

## Delivery sequence

- [x] Replace dotted-circle placeholder with the existing SVG mark; retain accessible branding when text hides on mobile.
- [x] Extract shared navigation, palette/atmosphere tokens and control styles from the approved deck.
- [x] Functions: preserve input, sampling, ranges and linked inspection; reconcile access to all existing function tools.
- [x] Derivatives: apply the deck with working tangent, derivative and inspection controls.
- [x] Integrals: apply the deck with bounds, signed area and numerical limitations.
- [x] Linear algebra and dimensional views: shared shell, controls and honest projection/slice captions.
- [x] Complex analysis, number theory and symbolic research: consistent editors, results and notebook workflows.
- [x] Comparison, animation, scanner, learning and existing physics tools: same shell, preserve capabilities, no physics engine expansion.
- [ ] Verify desktop/mobile layout, keyboard access and representative real workflows across every workspace.
- [ ] User reviews overall visual consistency; record their acceptance rather than self-rating.

## Release gates

Commit working milestones with actual dates. Run relevant frontend tests and build; run backend tests when kernel behavior changes and report unavailable services honestly. Browser-check each migrated workspace, including navigation, controls, overflow and retained workflows. Add tests only for meaningful regressions/invariants. Keep HANDOFF.md current. Never replace functioning tools with cosmetic demonstrations or silently remove features.

## Verification ledger — updated November 5

Implementation is not aesthetic acceptance. Workspace migrations are delivered; the broad verification gate remains open for the cross-palette and keyboard sweep recorded below.

| Workspace | Implemented | Live evidence | Remaining |
| --- | --- | --- | --- |
| Shared shell | Logo, navigation, four palettes, Quiet/Starfield, Appearance, playback | Navigation inspected; all four palette bases verified; Escape closes Appearance and restores focus | Extracted tokens verified live for all four palettes; remaining keyboard/mobile coverage across tools |
| Functions | Approved flight deck, bounded sampling, opt-in pointer, playback | User rated 9.1; ranges/playback checked; x² calculus round trip retained formula | Equation round trip through Compare verified; shared calculus retains range/inspection. Those view settings remain local when leaving the primary deck; no cross-workspace persistence claim. |
| Derivatives / Integrals | Shared Functions composition, tangent/rectangle overlays, linked convergence controls | Shared layout identical measured plot bounds; quadratic integral/reversed bounds and secant pause verified | User rated shared calculus nearly9; local motion refinement delivered; actual369px no-overflow checks passed for both modes; all four extracted palette values verified; final visual acceptance remains |
| Symbolic research | Readable editor/result, collapsible examples and file controls | Saved result loaded; restored service returns zeta(2)=pi²/6 | Fresh browser zeta(2)=pi²/6 and service retry passed; notes retained on record load; actual369px no-overflow passed. Browser export verified; downloaded artifact passed import parser and encrypted round trip with title/notes/result preserved. Plain and encrypted browser file-picker import passed on isolated localhost origin; title, notes, request and result preserved; passphrase cleared |
| Scanner | Deck controls, photo/review layout | Sample OCR through required review to Functions passed | PNG file chooser→OCR→required review→Functions verified; actual358px no overflow. All four palettes inspected with recognized sample retained; keyboard review checkbox unlocks Open in Functions. Camera hardware not exercised. |
| Comparison | Palette-aware curves, editors, values table | Hidden curve retains labelled table row; growth pack updates equations and values | Actual369px no-overflow passed; adaptive axis ticks implemented after discovering out-of-range labels. Revised ticks and manual x²+1 editing verified (value2/slope2 atx1) |
| Complex / implicit | Deck inspector and larger controls | Reciprocal contour≈2πi, normalized residue≈1 | Complex render and point inspector verified; implicit circle residuals verified at interior/on-curve points; actual358px no overflow. Theme visual review remains. Plot-specific notebooks are not implemented; symbolic notebook export/import is the existing supported workflow |
| Learning | Topic cards, readable labs, shared unit-circle playback | Filter narrowed to fractions; signed multiplication -1/3 × 1/6 = -1/18; 90° tangent undefined; impossible conditioning undefined; rotation play/pause held 212.85°; actual369px no overflow | Learn→shared Derivatives verified. Fraction/unit-circle palette fixes inspected in Solar dust; probability patterns/legend inspected in all four palettes with selections retained. Remaining: full unit-circle/fraction cross-palette visual sweep. |
| Linear algebra | Deck inputs, plot colours and Av readout | 90° rotation sends (2,1) to (-1,2), determinant 1 | Actual358px no-overflow verified; all four vector palettes inspected November5 with90° rotation retained and keyboard preset/Appearance/Escape checks passed |
| Dimensions | Existing engine with shared deck navigation, palette, layout and rotation playback | Live tesseract projection16/32 and w0 slice8/12; caption and single navigation inspected | Open inspector overlap fixed; pointer Play/Pause and stable paused angle verified. Expanded controls fit actual465px viewport; earlier288px no-overflow passed. Canvas/WebGL palette gaps fixed; Aurora2D and Solar dust3D inspected, Quiet removes stars, Moonlight/Starfield restored |
| Number theory / animation | Deck editors, results and playback controls | Exact gcd/Bézout example passed; animation Play/Pause reachedt2.7121 | GCD and playback journeys passed; actual358px no-overflow verified for both. Theme visual review remains |
| Physics | Stage-first deck, compact controls and shared playback | Orbit pause holds time; reset returns zero; pendulum switch resets controls | Actual358px no-overflow verified; revised nav keyboard access/no-overflow at actual300px verified November5. Fixed hardcoded SVG palette colours; All four palettes inspected after the fix; keyboard navigation/Appearance/Escape passed. No engine expansion |

Next: finish the cross-palette/keyboard sweep across secondary workspaces. File workflows and representative responsive journeys above are verified. User deferred visual review; do not interrupt for ratings. Do not mark this goal complete from build/test results alone.

November4 playback regression verification: after first-RAF clock anchoring, integral refinement pause/replay/resume reaches its100-rectangle endpoint; derivative pause holds and resumes to delta0.001. Play state restores on completion and browser error log is empty. Hidden-tab behavior remains unverified for this adapter revision.

November4 implicit palette sweep: all four contour/background palettes inspected live; equation and inspector coordinates preserved, residual0 at(2,0), keyboard Appearance selection/Escape passed. Solar dust/Starfield restored. Complex-domain phase colouring remains semantic and is not palette remapped.

## Remaining verification checklist — November 5 checkpoint

- [x] Regression suite: 73 app, 14 standalone core, 25 backend tests pass (112 total); latest production build passes.
- [x] Physics post-fix visual palette sweep, including Moonlight; browser errors empty.
- [x] Probability patterns and matching legend inspected across all four palettes; selection retention and impossible conditioning verified.
- [ ] Finish palette/keyboard visual review for complex-domain inspector, Compare, and remaining fraction/unit-circle views. Earlier workflow evidence above remains valid; this is not a request to repeat all numerical tests.
- [ ] Verify actual browser-hidden playback pause for the revised clock adapters.
- [ ] User final aesthetic acceptance, including revised navigation. User deferred review; do not infer acceptance from tests.

Camera hardware and remote CI have not been exercised in this UI audit. These are explicit limits, not claims of verified release coverage.

November6 symbolic palette checkpoint: existing saved Basel result inspected in all four palettes across the continuation; no new notebook records created. Loaded expression/result retained through offline service recovery via Retry. Restarted stopped localhost frontend5177 and backend5178; live status returned Local mathematics service. Screenshot /tmp/omd-symbolic-palettes.png.

November6 integer palette review: modular power example retains result1 mod17 through all four palettes. Maximum120-digit exponent (all9s) returns9 mod17 with399 steps; actual300px page has no horizontal overflow and step text wraps. Keyboard presets/calculation/Appearance verified, desktop viewport and Solar dust restored. Screenshot /tmp/omd-integer-palettes.png.

November6 Animation four-palette review: curve and surface inspected at heldt4.01, state retained. Playback reaches12 and restores Play. Attempted actual hidden-tab test via second visible IAB tab, but original document.visibilityState remains visible; this environment did not exercise hidden pause. Temporary tab closed, pausedt4.01/Solar dust restored. Screenshot /tmp/omd-animation-palettes.png.
