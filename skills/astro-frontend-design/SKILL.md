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

## 1. Set the theme first — no one-off scattered CSS
- **Global style entry**: `src/styles/global.css` already enables Tailwind v4, Typography, and DaisyUI v5 built-in themes (`corporate`, `business`, `light`, `nord`, `lofi`, `emerald`, `luxury`, `dim`).
- **Switch industry feel quickly**: change `"theme": "corporate"` in `src/data/site.config.json` (e.g. healthcare/SaaS → `nord` or `corporate`; heavy industry/hardware → `business` or `dim`; premium brand → `luxury`; green energy → `emerald`). `BaseLayout.astro` syncs `<html data-theme="...">` automatically.
- **Custom brand palette**: if the user provides primary/secondary brand colors, override them once in `src/styles/global.css` with a DaisyUI v5 theme block `@plugin "daisyui/theme" { name: "brand"; default: true; --color-primary: ...; --color-secondary: ...; --color-base-100: ...; }`. **Do not scatter hardcoded hex values across `.astro` pages.**

## 2. Components, typography & icons (reject “ugly AI look”)
- **Prefer DaisyUI semantic components + Tailwind layout**: nav `navbar`, hero `hero`, metrics `stats`, content `card`, buttons `btn btn-primary/outline/ghost`, tags `badge`, FAQ `collapse collapse-arrow`, specs `table table-zebra`, forms `input input-bordered` / `textarea textarea-bordered`.
- **Rich text always uses `prose`**: product detail copy, article body, about-us long text → `class="prose prose-lg max-w-none"` so heading levels, spacing, lists, and quotes stay coherent.
- **Icons only via `@lucide/astro`**: `import { ArrowRight, ShieldCheck, Factory, Mail } from '@lucide/astro';`, render `<ShieldCheck class="size-5 text-primary" />`. **Never use emoji as UI icons, and do not hand-write crude `<svg>` paths.**
- **Restrained hierarchy and whitespace**: use `max-w-6xl mx-auto px-4 sm:px-6` and `py-16 sm:py-24` breathing room; avoid loud purple-blue neon gradients and stacked shadows; fully responsive for mobile.

## 3. Chat-driven edits & isomorphic `seed/` data rules
- **Data landing (orthogonal to light/full)**: business copy/entities go only in `seed/**` (local) or CMS (live); pages bind fields via `site-loader` → `cmsFetchData`. **Even a one-line light copy change goes into seed/CMS** — never hardcode into `.astro`/components for convenience. For copy, fields, or collections, read `content-data-path`.
- **Keep `dataSource: "mock"` during the static phase**: multilingual copy/products/articles/FAQs live in `seed/*.json` (images in `seed/media/`). Mock uses local seed transport (isomorphic with `/api/p`); after switching to `cms`, the same client reads CMS (Binding preferred). `seed/**` is an injectable snapshot, not a live store. Publish with `publishMode=static|cms` (orthogonal to content mode); static bakes into the build; upgrade the same siteKey via cms — do not invent a second read path. `deploy_inject_seed` migrates seed as collection instances into CMS.
- **Data honesty rule**: enter real parameters when the user provides them; when missing, write restrained professional industry demo copy. **Never invent fake certification numbers, testimonials, or sales rankings.**
- **React island rule (prevent Cloudflare SSR dual-instance errors)**: any `.tsx` interactive component using React Hooks (`useState`, `useEffect`, etc.) **must** mount with `client:only="react"` in `.astro` pages (**never** `client:load` / `client:visible` — otherwise Astro v7 + `@astrojs/cloudflare` v14 workerd SSR can hit dual React instances and `Cannot read properties of null (reading 'useState')`). Static display content should use server-rendered `.astro` components.
- **Post-edit self-check**: run `npx astro check` / `webdesign_audit_seo_geo` only when this turn is classified/forced as **full pipeline** or the user explicitly asks. For **light**, stop after the edit — do not force the full gate suite — but **Content must still land in seed/CMS**; gates may be skipped, data landing may not.
