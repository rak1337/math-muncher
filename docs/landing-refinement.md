# Landing refinement — 2026-10-26

The user rated the previous direction 7/10. This iteration is awaiting their rating; 9/10 is not claimed. Feature work stays deferred.

| Before | After | Why |
| --- | --- | --- |
| Screenshot text and invisible hit regions | Native headings, buttons, form and cards | Selection, keyboard access and responsive readability |
| Desktop image scaled onto phones | Stacked hero and two-column cards | Preserve usable targets and type sizes |
| Pictured controls in hero artwork | Masked illustration with a real sine entry button | Avoid suggesting nonfunctional controls |
| Unimplemented capabilities in artwork copy | Supported subsets in native text | Match expectations to available tools |
| Duplicate imported skill folders | Six pinned canonical copies and provenance index | Consistent agent guidance and deliberate updates |

## Review and evidence

Reviewed ReferenceHome.tsx and reference-home.css against the current Web Interface Guidelines and the installed design-engineering guidance. Fixed nested main landmark, missing input name, pictured controls, touch feedback and modal scroll containment. Native dialog opens by keyboard, Escape closes it, invalid equations show inline errors and focus the field, and y=x^2 opens the existing 2D workspace.

69 frontend tests, 25 backend tests and production build passed. Browser widths 390 and 1200 CSS pixels had no document overflow. Existing bundle-size warning remains; no remote CI or frame-rate claim. Catalog doctor verified all six managed copies.

Artwork is static presentation cropped with CSS from the user-supplied reference, alongside the earlier generated galaxy background. It is not a live function result. Broader dimensional capabilities remain tracked in dimensional-engine.md. Future work should follow user visual feedback before adding features.
