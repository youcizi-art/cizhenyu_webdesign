---
name: astro-frontend-design
description: Astro v7 + Tailwind v4 + DaisyUI v5 + Lucide Skin rules. With blueprint, consume brand-tokens only — do not switch built-in themes.
---

# Frontend Skin

Stack: Astro v7 + `@astrojs/cloudflare` v14 + Tailwind v4 + DaisyUI v5 + `@lucide/astro`. Canon: `docs/AGENT_CANON.md`.

## Theme

- After materialize: `data-theme="brand"` + `brand-tokens.css` only. Do not switch to `corporate`/`nord`/… or hand-write a second brand theme in `global.css`.
- Bare template (no tokens yet): built-in `site.config.theme` OK until materialize.

## Skin craft

- DaisyUI semantics + Tailwind layout; rich text `prose`; icons `@lucide/astro` (no emoji UI).
- Prefer `max-w-6xl mx-auto px-4 sm:px-6`; avoid purple neon / stacked shadows.
- React islands with hooks: **`client:only="react"`** only.

## Data

- Business copy → seed/CMS via `content-data-path`; pages bind loader fields.
- `publishMode=static|cms`; forum/qa stay workers under static. No second read path.
- Never invent fake certifications / rankings.

## Gates

- full / asked: `astro check` + audits. light: stop after edit; still land Content for this turn’s edits.
- Aesthetic authority: blueprint Material → Composition → Floor (not ui-ux / modern-layout as first brief).
