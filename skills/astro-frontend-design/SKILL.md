---
name: astro-frontend-design
description: Frontend visual design and chat-driven iteration rules for a single Astro v7 + Tailwind CSS v4 + DaisyUI v5 + Lucide site. Use when creating or editing frontend pages, theme colors, layout, or demo content.
---

# Astro v7 + DaisyUI v5 Frontend Visual Design & Interaction Spec

This workspace is a standalone **Astro v7 (`^7.4.12`) + `@astrojs/cloudflare` v14** frontend site initialized by **CiZhenYu WebDesign Studio**, with a commercial design stack preinstalled:
- **Tailwind CSS v4 (`@tailwindcss/vite`)**
- **DaisyUI v5 (MIT semantic components and theme engine)**
- **`@tailwindcss/typography` (`prose` publication-grade rich text)**
- **`@lucide/astro` (1500+ consistent line icons, official Astro v7 support, compile-time inline SVG)**

Canon: `docs/AGENT_CANON.md` (theme authority + Content vs Skin).

## 1. Set the theme first — no one-off scattered CSS

### With blueprint / after materialize (default Studio path)
- **Authority**: `data-theme="brand"` + `src/styles/brand-tokens.css` (+ `src/data/design-tokens.json`).
- **Do not** switch `site.config.json` `"theme"` to DaisyUI built-ins (`corporate`, `nord`, `business`, …) to “pick a feel” — that fights Material.
- **Do not** hand-author a second `@plugin "daisyui/theme" { name: "brand"; …}` in `global.css` when `brand-tokens.css` already exists.
- Change brand colors only via blueprint rematerialize / token recompile — **no scattered hex** on pages.

### Bare template (no `brand-tokens.css` yet)
- Local preview may use a DaisyUI built-in from `site.config.theme` until materialize. After materialize, expect `"theme": "brand"`.

## 2. Components, typography & icons (reject “ugly AI look”)
- **Prefer DaisyUI semantic components + Tailwind layout**: nav `navbar`, hero `hero`, metrics `stats`, content `card`, buttons `btn btn-primary/outline/ghost`, tags `badge`, FAQ `collapse collapse-arrow`, specs `table table-zebra`, forms `input input-bordered` / `textarea textarea-bordered`.
- **Rich text always uses `prose`**: product detail copy, article body, about-us long text → `class="prose prose-lg max-w-none"`.
- **Icons only via `@lucide/astro`**: **Never** use emoji as UI icons; do not hand-write crude `<svg>` paths.
- **Restrained hierarchy and whitespace**: `max-w-6xl mx-auto px-4 sm:px-6` and `py-16 sm:py-24`; avoid loud purple-blue neon gradients and stacked shadows; fully responsive.

## 3. Chat-driven edits & isomorphic `seed/` data rules
- **Data landing (orthogonal to light/full)**: business copy/entities go only in `seed/**` (local) or CMS (live); pages bind fields via `site-loader` → `cmsFetchData`. **Even a one-line light copy change goes into seed/CMS** — never hardcode into `.astro`/components. Details: `content-data-path`.
- **Keep `dataSource: "mock"` during the static phase**: multilingual copy lives in `seed/*.json`. Publish with `publishMode=static|cms` (orthogonal to content mode). **forum/qa** types stay `workers_static_assets` even under static. Do not invent a second read path.
- **Data honesty**: enter real parameters when provided; when missing, restrained professional demo copy. **Never invent fake certifications, testimonials, or sales rankings.**
- **React island rule**: Hooks components **must** mount with `client:only="react"` (**never** `client:load` / `client:visible`).
- **Post-edit self-check**: run `npx astro check` / audits only on **full** or when the user explicitly asks. For **light**, stop after the edit — skip the gate suite — but Content for this turn’s edits still lands in seed/CMS.

## 4. Aesthetic authority reminder
When `site-build-blueprint` exists: **Material → Composition → Floor** win. Do **not** open `ui-ux-design-system` or `modern-layout-archetypes` as a competing first-pass brief (clarifier only if Floor fails).
