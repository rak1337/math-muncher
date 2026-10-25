# Coordinate workspace

The user rejected the previous observatory treatment. This revision puts the coordinate plane itself in charge of the composition.

- Charcoal #121418 for navigation, slate #171b24 for the plane, #222938 for the equation editor, white #eef1ed for text and blue #75a7ff for the function.
- DM Sans carries navigation and controls. Georgia is reserved for expressions and mathematical values.
- Named tools run across the top. The plane fills the available workspace; its editor sits inside the upper left, view controls at the lower right, parameters along the right edge.
- On phones, navigation scrolls horizontally and the inspector follows the graph. Explanations and sampled examples sit below the instrument.
- The camera uses equal horizontal and vertical unit scales, supports dragging and arrow keys, and resets with Home or Reset zoom. Transformation grids remain bounded mathematical patches, not infinite grids.

The distinctive element should be the mathematics under direct manipulation. Avoid restoring large decorative headings, an icon-only rail or explanatory taglines around it. Aesthetic acceptance is not inferred from passing checks.

The shared theme remains in src/workbench-theme.css; component styles retain mathematical layout. Keep mathematical warnings, assumptions and import/security guidance: these communicate actual limitations.


## The Fold — iteration 1

The canvas revision received 1.5/10; horizontal navigation was the retained element. The next composition uses an oversized typeset complex exponential opposite a luminous orthographic construction. Colour connects the real and imaginary components to their projected traces. An unfolding slider interpolates the θ coordinate from a circle to a helix; playback is opt-in. The palette is midnight #0c1019, white #f5f5f0, cyan #8be8ff, violet #acaaff and blue #729eff.

This is the first reviewable construction, not a universal visualization engine or a redesign of every tool. The ordinary equation editor is immediately available. User approval requires their own rating above 7/10.


## Dimensional studio — iteration 2

The first Fold received 3/10: the equation and graph were liked, but the large handoff button and separate editor were rejected. Coordinate expressions now live on the same stage. Horizontal dimension selection supports 1–12 coordinates, with rotation restricted to selectable x1–xj planes and a labelled orthographic view. Stars are a static, sparse backdrop; motion comes from the mathematical controls and remains opt-in. This is a bounded parametric-curve tool, not a claim to display higher dimensions directly.


## Functions first

User priority is Functions, Derivatives, Integrals, then physics/rest. The real-function form now shares the dimensional construction stage. Equation-kind and dimension controls occupy one desktop row; editable bounds and labelled axes establish the mathematical domain. Keep applied expressions when switching representations. Camera gestures have keyboard/slider alternatives. Overall acceptance requires the user's 9/10; no implementation milestone alone satisfies that.


## Structural prototypes for selection

The user rejected palette-only variants. DesignStudies.tsx and design-studies.css implement three distinct screen structures around the same helix: Orbital Instrument uses a full canvas and edge instruments; Living Manuscript connects term selection to marginal explanation and controls; Dimensional Lens uses selectable orthographic projections around a main view. Playback is opt-in; stars are static. These are bounded comparison prototypes, with the existing workbench one action away. Await the user's choice before applying a visual system to other tools.
