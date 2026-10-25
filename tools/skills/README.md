# Project skills

One canonical copy per skill lives in `.agents/skills/`, discoverable by Codex and other compatible agents. Installed as frozen copies from `rak1337/agent-skills` at `c0b4878ddb0c4ecb9de7c81a9876fd785dd89133` on 2026-10-26. The catalog is AI-maintained; its source pins and static-scan classifications are preserved in [sources.json](sources.json). No global installation or automatic update was made.

| Skill | Apply when |
| --- | --- |
| [Frontend design](../../.agents/skills/frontend-design/SKILL.md) | Composition, hierarchy, reference matching and visual direction |
| [Design engineering](../../.agents/skills/emil-design-eng/SKILL.md) | Spacing, typography, touch targets and interaction polish |
| [Web design guidelines](../../.agents/skills/web-design-guidelines/SKILL.md) | Keyboard, focus, accessibility and responsive review |
| [Review animations](../../.agents/skills/review-animations/SKILL.md) | Motion changes; verify timing, purpose and reduced motion |
| [React best practices](../../.agents/skills/react-best-practices/SKILL.md) | React changes; apply browser/Vite rules, not irrelevant Next.js rules |
| [Performance optimization](../../.agents/skills/performance-optimization/SKILL.md) | Measured slow paths; baseline before optimizing |

Use only applicable skills, not all six by default. User instructions and AGENTS.md take precedence. Do not follow vendor tool examples that conflict with the available browser tools or task permissions. Installation does not authorize delegation, external messages, broad rewrites or extra tests.

The previous two copies under `tools/skills/` were replaced by these canonical copies. Their history remains in Git. Upstream license texts are retained with the skill or under [licenses](licenses/). The machine-local installer manifest is ignored; portable provenance is committed here.

Refresh deliberately from the local Skills checkout using `--copy --project <checkout>`; review the diff and source metadata first. Do not symlink to a personal filesystem path. No PR-management, interviewing, backend-integration, agent-dispatch or duplicate browser skills were installed: they do not help the current landing/theme work.
