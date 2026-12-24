---
name: content-data-path
description: Canonical landing path for business data (seed/CMS) and Skin wiring rules. Required when editing copy, products, articles, FAQs, collection fields, navigation, or homepage narrative; orthogonal to light/full pipeline — even light data edits must go into seed/CMS, never HTML.
---

# Content Data Path

Canon: `docs/AGENT_CANON.md` (Content vs Skin ⊥ light/full).

## 0. Orthogonal to Pipeline (read first)

| Concept | Controls |
| --- | --- |
| **This spec** | Where business data is written and how pages read it |
| **light / full** | How wide this turn’s changes are, and whether full delivery gates run |

- light **does not waive** this spec: changing one slogan / one product name still writes `seed/**` (local) or CMS (live).
- full **does not replace** this spec: even a complete gate suite does not allow pasting body copy into `.astro` as a shortcut.

## 1. Single path

```
Business data → seed/** (mock) or CMS (cms)
             → site-loader (cmsFetchData)
             → pages / components bind fields only
```

- `seed/**` = injectable snapshot, **not** a second public API.
- **Forbidden**: page `import` of seed JSON; marketing arrays in pages as source of truth; inventing a static-only file-read path.

## 2. Content vs Skin

| Layer | Where it lives | Hardcode? |
| --- | --- | --- |
| Content | `seed/*.json` / CMS; homepage narrative prefers `content_block` | **Forbidden**: large business/marketing copy in `.astro`/TSX |
| Skin | `src/pages`, `components`, `styles` | Structure, rhythm, tokens, short UI chrome (e.g. “Submit”) |

## 3. How to edit by task

### 3.1 Copy / entity data

1. Confirm content mode: `mock` → edit only `seed/**`; `cms` → edit only CMS (dual-write forbidden by default).
2. Find the matching collection file (e.g. `seed/article.json`, `seed/content_block.json`, `seed/nav_menu_item.json`).
3. Edit each locale field; field names must already exist in `collections.contract.ts`.
4. If the page is not wired yet: map fields in the loader, then use loader return values in Astro — **do not** put new copy in page literals.

### 3.2 Model fields / new collections

Change all of these together — none optional:

1. `src/data/contracts/collections.contract.ts`
2. `site.config.json` → `enabledModules`
3. `seed/{logical}.json` + `seed.manifest.json`
4. `site-loader.ts` mapping
5. When needed: routes / sitemap / `revalidate-map` prefixes

Then run `webdesign_validate_cms_contract`. Do not invent fields only in component props.

### 3.3 Homepage section narrative

- When `content_block` is enabled: edit `block_key` entries in `seed/content_block.json` (e.g. hero/cta); homepage uses `loadContentBlocks()`.
- **Forbidden**: hardcoding paragraphs on the homepage for convenience, or disabling `content_block` to avoid wiring.

### 3.4 User pastes long copy

Default action: **write into seed/CMS** → wire up. Forbidden: “paste into HTML first, migrate later.”

## 4. Forbidden list

- Long marketing / bilingual ternary strings in pages or components
- `import … from '../../seed/…'` or `fetch('/seed/…')` as the primary read path
- Using new field names in pages without updating the contract
- Using light “stop after edit” as an excuse to skip seed/CMS writes

## 5. Pre-completion checklist (any pipeline)

- [ ] New/changed business sentences this turn appear in seed or CMS, not only in HTML
- [ ] modules ↔ contract ↔ seed(+manifest) ↔ `seed-registry.ts` still aligned
- [ ] Reads still go only through `cmsFetchData` / site-loader
- [ ] You can point to which files are Content and which are Skin
- [ ] **Depth**: no title-only homepage modules (`content_block.features` ≥2 real cards when present); list entities have non-empty detail `content` (cases: challenge+solution); no `Replace this stub` / `*-stub-1` residue left as “done”
- [ ] **Routes**: enabled modules must not keep stub-kill `getStaticPaths(){ return [] }` detail pages

`webdesign_audit_cms_readiness`: required for **full** / pre-launch only. **Not** forced on light — do not use a visual-only light turn to silently rewrite whole-site seed depth; if stub/demo-brand/title-only debt remains, escalate to **full** (or tell the user to force full). Never use “audit not run” to hide data written into pages.

Canon: `docs/AGENT_CANON.md` (Content vs Skin ⊥ light/full).
