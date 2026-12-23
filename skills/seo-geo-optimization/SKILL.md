---
name: seo-geo-optimization
description: Built-in SEO / GEO (generative engine optimization) and 48h edge-cache compliance standards for Astro sites. Follow and self-check when adding pages, changing routes, or preparing to go live.
---

# Site SEO / GEO & Edge Performance Spec

This project already ships a production SEO, GEO, and edge HTML cache foundation in `src/core/` and `src/middleware.ts`. **Never delete or weaken core capabilities under `src/core/`.**

## 1. Per-page SEO standards (required)
1. **Always use `BaseLayout.astro`**: every business page must pass a clear, non-duplicated `title`, `description`, `locale`, and `restPath` (used to auto-generate Canonical and multilingual `hreflang` + `x-default` alternates).
2. **Single `<h1>` iron rule**: every page must have exactly one `<h1>` containing the core business keyword; heading levels follow `h1 -> h2 -> h3` strictly.
3. **Structured data (Schema.org JSON-LD)**: build via `src/core/seo/schema-org.ts` and pass `jsonLdNodes` to `BaseLayout` (home: `Organization` + `FAQPage`; product detail: `Product` + `BreadcrumbList`; article: `Article` + `BreadcrumbList`).
4. **Sitewide index routes**: after adding locales or dynamic content-collection routes, ensure `src/pages/sitemap.xml.ts` auto-includes the URLs and `src/pages/robots.txt.ts` correctly points at the Sitemap.

## 2. Per-page GEO (AI-search friendly) standards (required)
1. **Above-the-fold factual short answer (`<GeoAnswer />`)**: home, product detail, and core solution/article pages must mount `src/core/geo/GeoAnswer.astro` in the hero region, bound to the entry’s `short_answer` field (50–120 characters of high-density objective conclusion for ChatGPT / Perplexity / Google AI Overviews citation).
2. **Structured parameter table (`<SpecTable />`)**: product or technical solution pages prefer a semantic `<table>` (`src/core/geo/SpecTable.astro`) for quantifiable specs, not image-only param tables.
3. **AI index file `/llms.txt`**: keep `src/pages/llms.txt.ts` outputting company positioning, core product summaries, and canonical links.

## 3. Edge cache & streaming pitfalls
- `src/middleware.ts` uses `await response.arrayBuffer()` to read HTML and write 48h `CDN-Cache-Control` plus Worker Cache API, with `src/pages/api/revalidate.ts` for precise purge on CMS updates (**runtime only when `deployTarget=workers_static_assets`**; showcase `pages` bakes HTML — rebuild to refresh). Do not rewrite the middleware to an unsafe streaming `response.clone()` pattern.

## 4. Deterministic self-check tools
On **full pipeline**, when adding/heavily changing routes or pages, or before go-live, call MCP tool **`webdesign_audit_seo_geo`** (pass current `siteKey`), scan, and fix to 100%. Local copy/style **light edits** do not need this gate every turn.
