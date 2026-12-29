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
3. **AI index files `/llms.txt` + `/llms-full.txt`**: keep compact facts in `llms.txt.ts` and expanded excerpts in `llms-full.txt.ts`; robots comments should point at both.
4. **Crawler policy**: search/retrieval bots (incl. Baiduspider / Bytespider) must be Allow; training-only bots may Disallow — never put Bytespider in the training blacklist.

## 3. Edge cache & streaming pitfalls
- Keep `middleware.ts` + `api/revalidate.ts` cache behavior; do not rewrite to unsafe `response.clone()` streaming. cms → workers SSR；static 展示站 → pages bake；**forum/qa 在 static 下仍 workers**。

## 4. Deterministic self-check tools
On **full pipeline**, when adding/heavily changing routes or pages, or before go-live, call MCP tool **`webdesign_audit_seo_geo`** (pass current `siteKey`), scan, and fix to 100%. Local copy/style **light edits** do not need this gate every turn.
