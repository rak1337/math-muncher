# Observatory interface

The workspace should feel like an instrument for manipulating mathematics. The curve, plane or result is the primary visual; surrounding controls support that object.

- Charcoal `#101113`, graphite `#191b1f`, chalk `#eef1ed`, electric blue `#497cff`, pale blue `#9dbbff`, muted text `#b2b6bf`.
- Georgia italic gives workspace titles the character of mathematical notation. DM Sans keeps controls and prose compact. Existing local fallbacks work without Google Fonts.
- A slim mathematical tool dock opens into named navigation. Names also appear on hover/focus; mobile uses a horizontally scrolling strip with visible labels.
- The coordinate plane and equation editor are one connected instrument, with parameters beside it on wide screens. Explanations expand below; examples show their actual sampled curves.

```text
 dock   One More Dimension                         Explore mathematics
        Functions
        ┌──────────────────────────────┐  Parameters
        │        coordinate plane      │  a ─────●─
        │                              │  b ──●────
        ├──────────────────────────────┤  Components
        │ ƒ(x) = expression     [Plot] │
        └──────────────────────────────┘
        Explore this formula                               +
        ~ wave       ∪ quadratic      / exponential
```

The initial broad boxed-dashboard treatment was rejected: it gave labels and cards the same weight as the plot. This composition reduces containers, uses the expression as part of the instrument, and reserves strong colour for mathematical marks and actions. It retains the user's charcoal/white/blue direction instead of imitating another product's palette.

`src/workbench-theme.css` owns this shared visual system; component styles retain mathematical layout. Keep it as one theme rather than adding another override file. Mathematical warnings, model assumptions and import/security guidance are functional content, not decorative helper text. Never remove them merely to shorten a screen.
