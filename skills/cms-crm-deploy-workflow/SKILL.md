---
name: cms-crm-deploy-workflow
description: End-to-end rules for frontend–backend data wiring, CMS collection field constraints, CRM mounting, Deploy seed injection, and Cloudflare edge publish. Use when the user asks to connect the backend, import data, or go live.
---

# CMS / CRM Wiring, Seed Injection & Edge Publish Workflow

When the user is happy with the static site in chat and asks to connect a CMS backend, configure CRM, or deploy live, complete the loop strictly via the injected **`cmsmcp`**, **`crmmcp`**, and **`webdesign` (including `deploy_*`)** MCP tools.

## 0. Content mode (local / live)

Business-data landing details (orthogonal to light/full) are in **`content-data-path`**: copy/collections always write seed or CMS — never page literals.

Studio top bar can switch modes, or use **`webdesign_set_content_mode`** (`mode: local|live`):

| Mode | `dataSource` | Agent writes content | Preview reads (same `cmsFetchData`) |
| --- | --- | --- | --- |
| **local** | `mock` | Edit only `seed/**` (default) | Local seed transport (isomorphic with /api/p) |
| **live** | `cms` | Edit only live CMS / cmsmcp (default) | Prefer CF Service Binding; `PUBLIC_CMS_API_BASE` as public fallback |

- **Dual-write forbidden by default**; only when the user explicitly asks to “change both local and live” edit both sides.
- If data exists on only one side → edit that side only, and say so.
- **Full sync** (seed + media → CMS → edge) = **`deploy_publish_site`** (`publishMode=cms`, `deployMode=update`) — not automatic on every edit.


## 0.1 Publish shape (static / cms) — one site codebase, two publish modes

**Principle**: pages / loader only go through `cmsFetchData`; `seed/**` is always an injectable snapshot, **not** a publicly browsable live store. Static vs CMS is Deploy `publishMode`, not two site codebases.

| publishMode | Build reads | What Deploy does | Live content edits |
| --- | --- | --- | --- |
| **static** | Force PUBLIC_DATA_SOURCE=mock (seed transport); content baked into the artifact | Upload dist only; no inject, no FrontendSite registration | After seed changes, **rebuild and redeploy** |
| **cms** | After bootstrap+seed inject, PUBLIC_DATA_SOURCE=cms (Binding preferred / api fallback) | inject + upload dist + wire CMS | **pages**: edit CMS then **rebuild/redeploy**. **workers**: edit CMS (+ `/api/revalidate` webhook) |

**Static → CMS upgrade** (same siteKey, no page rewrite):
1. seed / contract are finalized;
2. deploy_publish_site (publishMode=cms): create models/collections + inject + rebuild;
3. switch dataSource: cms / Studio live;
4. **Forbidden**: inventing a second static-only read path (direct file reads, live GET of raw seed JSON as primary path, etc.).

**Cache:** showcase sites default to `deployTarget=pages` → content baked into the artifact (`dist/_headers` + rebuild/redeploy). FrontendSite `/api/revalidate` webhook is registered **only** for `workers_static_assets`. Each deploy bumps `HTML_CACHE_EPOCH` and requests `ensureHtmlCacheRules` (custom-domain Zone Rules). See `docs/DEPLOY_CACHE_BRIDGE.md`. On pages, do not expect “edit backend → instant cache-cleared new page.”

## 1. Check Deploy environment context first
Call `deploy_get_context` first:
- Check `cms.loggedIn` and `cms.origin` (if not logged in, ask the user to sign into the target CMS in Deploy);
- Check `crm.loggedIn` and `crm.origin` (if CRM wiring is needed);
- Check `cf.authorized` and `cf.zones` (available Cloudflare custom domain suffixes).

## 2. `cizhenyu_payload` three-layer field iron rules & collection modeling
Before changing collections or creating tables, keep `src/data/contracts/collections.contract.ts` in sync and pass **`webdesign_validate_cms_contract`**:
- **Namespace isolation**: set `ns = siteKey.replace(/-/g, '_')`. Every collection `slug` must be `{ns}_{logical}` (e.g. `acme_product`, `acme_company_info`, `acme_inquiry`). Nav groups hang under `{ns}/settings|products|content|business`.
- **Prefer global shared models**: reuse standard models (`company_info`, `b2b_product`, `product_category`, `article`, `case_study`, `industry`, `faq`, `page`, `content_block`, `nav_menu`, `b2b_inquiry`, `online_message`) as-is — **never modify fields on existing global shared models**. If a custom model is truly needed, `modelSlug` must start with `{ns}_` (e.g. `acme_timeline`).
- **Three-layer field taboos**:
  1. **Never define system column names**: `id`, `locale`, `language_group_key`, `created_at`, `updated_at`, `created_by`, `updated_by`.
  2. **Reserved capability fields locked**: public list collections (`apiMode: "public_read"`) use `status` (`select`: `draft`/`published`) and `sort_order` (`number`); anonymous submit collections (`apiMode: "submit_only"`, e.g. `{ns}_inquiry`) **must not include a `status` field**.
  3. **Allowed field types** (match CMS `MODEL_FIELD_TYPES`): only `text`, `textarea`, `number`, `richtext`, `image`, `media`, `json`, `relation_single`, `relation_multi`, `reference`, `multi_image`, `multi_file`, `radio`, `select`, `multi_select`, `checkbox`. Do not use deprecated aliases `file` / `boolean` / `date` / `relation`.

### Idempotent `cmsmcp` table-create order (pass `confirm: true` after user confirmation)
1. `cms_nav_group_ensure`: create `{ns}` and subgroups (`settings`, `products`, `content`, `business`).
2. `cms_models_ensure`: call only when `{ns}_*` custom new models exist (skips existing global models automatically).
3. `cms_collections_ensure`: create all `{ns}_{logical}` collections per contract and set `public_read` or `submit_only` policies automatically.

## 3. One-shot Deploy inject of `seed/` multilingual initial data & media
After collections exist, do not hand-write per-row insert scripts:

> The deploy pipeline auto-runs `reconcileCollectionsWithSeed` before bootstrap/inject: collections present in `seed/*.json` but missing from the contract (e.g. Agent-created `ui_strings`) are added to the create list and written back to `collections.contract.ts`, avoiding Deploy “missing collection” blockers.

1. Confirm site-root `seed/seed.manifest.json` `locales` and `seedOrder` fully cover every `seed/*.json` file (display entries need `"status": "published"`; images may live in `seed/media/` and be referenced relatively in JSON).
2. Call **`deploy_inject_seed`** (pass `siteKey` and `confirm: true`): Deploy’s native engine uploads `seed/media/*` to CMS R2, rewrites `b2b_*` → `{ns}_*`, resolves `__BY_SLUG__` relations, and idempotently batch-writes all locales.
3. After inject, the site switches to live mode (`dataSource: "cms"`); you can also use `webdesign_set_content_mode` (`mode: live`) or the Studio top bar. For local drafting, switch back to `local`. Ensure loader paths align with `/api/p/data/{ns}/{subGroup}/{ns}_{logical}`.

## 4. Lead forms & CRM wiring (user chooses A, B, or both)
- **Option A (default built-in, zero external deps)**: use CMS native `{ns}_inquiry`; frontend `InquiryForm.astro` posts via `/api/inquiry` to `/api/p/submit/{ns}/business/{ns}_inquiry`.
- **Option B (mount CRM chat/lead widget)**: `enableCrmWidget` is the **sole switch** (same conversion Dock), three sources of truth — blueprint, preview “widget toggles”, deploy page. Checking it at any stage rematerializes `site.config.crmWidget`; **must not overwrite finalized `seed/nav_menu*`** (materialize only appends missing module nav items); `CrmChatWidget.astro` injects the official three-script block when `enabled`+`origin`; when off, output nothing and register no domain.
  - **Deploy-time registration**: only when the widget is enabled, show “create monitoring site / append to existing / skip”; after successful go-live, call CRM `/api/admin/sites` with the final hostname (failure does not roll back CF; retry via `POST .../crm-register`). Agent uses `crm_site_create` / `crm_site_domain_add` (`confirm:true`).
  - Day-to-day customer lookup and follow-up continue via `crmmcp` customer/follow-up tools.

## 5. One-shot build & publish to Cloudflare edge
1. Before go-live (full delivery), run `npx astro check` and `webdesign_audit_seo_geo` to zero errors; do not apply this ritual to unrelated light edit turns.
2. Confirm the target domain with the user (leave empty for default `*.workers.dev`, or pick a custom subdomain under `cf.zones`, e.g. `www.example.com`).
3. Call **`deploy_publish_site`** (pass `siteKey`, `domain`, `confirm: true`, CMS mode): **showcase sites still use `pages`** (build-time inject `PUBLIC_CMS_API_BASE` to pull CMS finals); only forum/qa-type sites use `workers_static_assets`. After upload, Deploy configures `SITE_KEY` / `PUBLIC_CMS_API_BASE` and binds the domain. **Registers `FrontendSite` webhook only when `deployTarget=workers_static_assets`** (pages bake content — no live revalidate). Pure static go-live uses `publishMode=static` (build reads seed via the same `cmsFetchData`, content baked into the artifact; no CMS; later upgrade the same `siteKey` with `publishMode=cms`).
