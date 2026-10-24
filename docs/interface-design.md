# Coordinate workspace

The user rejected the previous observatory treatment. This revision puts the coordinate plane itself in charge of the composition.

- Charcoal #121418 for navigation, slate #171b24 for the plane, #222938 for the equation editor, white #eef1ed for text and blue #75a7ff for the function.
- DM Sans carries navigation and controls. Georgia is reserved for expressions and mathematical values.
- Named tools run across the top. The plane fills the available workspace; its editor sits inside the upper left, view controls at the lower right, parameters along the right edge.
- On phones, navigation scrolls horizontally and the inspector follows the graph. Explanations and sampled examples sit below the instrument.
- The camera uses equal horizontal and vertical unit scales, supports dragging and arrow keys, and resets with Home or Reset zoom. Transformation grids remain bounded mathematical patches, not infinite grids.

The distinctive element should be the mathematics under direct manipulation. Avoid restoring large decorative headings, an icon-only rail or explanatory taglines around it. Aesthetic acceptance is not inferred from passing checks.

The shared theme remains in src/workbench-theme.css; component styles retain mathematical layout. Keep mathematical warnings, assumptions and import/security guidance: these communicate actual limitations.
