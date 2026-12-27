---
name: cms-crm-deploy-workflow
description: CMS/CRM wiring and Cloudflare publish. Use ONLY when the user explicitly asks to go live / publish / deploy, or Studio「交付与上线」handoff. Never during blueprint-first build or ordinary seed/Skin edits.
---

# CMS / CRM Wiring, Seed Injection & Edge Publish Workflow

**Gate:** Do **not** open this workflow after blueprint build or local seed edits alone. Static Pages and cms workers are both production. Proceed only when the user clearly asks to 上线/部署/发布/publish/go-live, or Studio publish-wizard handoff injects a deploy prompt.

When that intent is present, complete the loop via **`cmsmcp`**, **`crmmcp`**, and **`webdesign` (`deploy_*`)** tools. **Studio light/auto handoff = publish only** (no delivery-gate suite); **full** may audit first. go-live ≠ full.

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
| **static** | Force PUBLIC_DATA_SOURCE=mock (seed transport); content baked into the artifact | Showcase → `deployTarget=pages`; **forum/qa stay `workers_static_assets`** even under static | After seed changes, **rebuild and redeploy** |
| **cms** | After bootstrap+seed inject, PUBLIC_DATA_SOURCE=cms (Binding preferred / api fallback) | inject + **workers_static_assets** SSR upload + FrontendSite webhook | Edit CMS → `/api/revalidate` (edge purge); HIT visitors skip CMS |

**Static → CMS upgrade** (same siteKey, no page rewrite):
1. seed / contract are finalized;
2. deploy_publish_site (publishMode=cms): create models/collections + inject + rebuild;
3. switch dataSource: cms / Studio live;
4. **Forbidden**: inventing a second static-only read path (direct file reads, live GET of raw seed JSON as primary path, etc.).

**Cache:** cms → workers + `/api/revalidate`（`paths` / `collections` / `purge=chrome` **局部**；`purge=all` 全量）。static 展示站 → pages；**forum/qa 仍 workers**。见 `docs/CACHE_STRATEGY.md` / `DEPLOY_CACHE_BRIDGE.md`。Canon §4。

## 1. Check Deploy environment context first
Call `deploy_get_context` first:
- Check `cms.loggedIn` and `cms.origin` (if not logged in, ask the user to sign into the target CMS in Deploy);
- Check `crm.loggedIn` and `crm.origin` (if CRM wiring is needed);
- Check `cf.authorized` and `cf.zones` (available Cloudflare custom domain suffixes).

## 2. Preferred go-live path (one-shot) — only after explicit publish intent

**Default for CMS publish:** `webdesign_validate_cms_contract` → **`deploy_publish_site`** (`publishMode=cms`, `confirm: true`).

That single call runs Deploy `bootstrap-site` (models/collections) + `inject-seed` + workers build/upload + FrontendSite webhook. Do **not** routinely call `deploy_inject_seed` before `deploy_publish_site` (double inject).

`confirm:true` is required by the tool **and** must follow **user/wizard publish intent** already present in this turn — never self-approve go-live after a normal build.

**Manual repair only (cmsmcp):** when tables are missing after a failed bootstrap, or the user asks to wire CMS without full publish:
1. `cms_nav_group_ensure` → `{ns}` + subgroups  
2. `cms_models_ensure` — only for `{ns}_*` custom models  
3. `cms_collections_ensure` — `{ns}_{logical}` + policies  
4. Optional standalone `deploy_inject_seed` (`confirm: true`; update → `skipExisting: true`)

### Contract iron rules (before bootstrap or cmsmcp)

- Keep `collections.contract.ts` in sync; `ns = siteKey.replace(/-/g, '_')`; slug `{ns}_{logical}`.
- Prefer global shared models — **never mutate** their fields; custom models must be `{ns}_*`.
- Never system columns (`id`, `locale`, `language_group_key`, timestamps, by-user).
- `public_read` needs `status` + `sort_order`; `submit_only` must **not** have `status`.
- Field types: only CMS `MODEL_FIELD_TYPES` (no `file`/`boolean`/`date`/`relation` aliases).
- Pipeline auto-`reconcileCollectionsWithSeed` before bootstrap/inject.

## 3. Seed / media (when not using one-shot)

If injecting alone: ensure `seed/seed.manifest.json` covers every `seed/*.json`; `deploy_inject_seed` uploads media, rewrites `b2b_*` → `{ns}_*`, resolves `__BY_SLUG__`. Then live mode (`dataSource: cms`) via publish or `webdesign_set_content_mode`.

## 4. Lead forms & CRM wiring (user chooses A, B, or both)
- **Option A (default built-in, zero external deps)**: use CMS native `{ns}_inquiry`; frontend `InquiryForm.astro` posts via `/api/inquiry` to `/api/p/submit/{ns}/business/{ns}_inquiry`.
- **Option B (mount CRM chat/lead widget)**: `enableCrmWidget` is the **sole switch** (same conversion Dock), three sources of truth — blueprint, preview “widget toggles”, deploy page. Checking it at any stage rematerializes `site.config.crmWidget`; **must not overwrite finalized `seed/nav_menu*`** (materialize only appends missing module nav items); `CrmChatWidget.astro` injects the official three-script block when `enabled`+`origin`; when off, output nothing and register no domain.
  - **Deploy-time registration**: only when the widget is enabled, show “create monitoring site / append to existing / skip”; after successful go-live, call CRM `/api/admin/sites` with the final hostname (failure does not roll back CF; retry via `POST .../crm-register`). Agent uses `crm_site_create` / `crm_site_domain_add` (`confirm:true`).
  - Day-to-day customer lookup and follow-up continue via `crmmcp` customer/follow-up tools.
- **Option C (member login-status widget, read-only)**: `enableMemberAuthWidget` (same three sources). Materialize writes `site.config.memberAuthWidget`; `MemberAuthWidget.astro` injects CMS `{memberOrigin}/embed/member-status.js` when `enabled`+`origin`. Mount `#cz-member-auth` in header (move/skin OK; do not rename; do not invent Cookie probes to `/api/member/auth/me`). Session stays on my./member host; display site only mirrors status. Allowlist = CMS **Frontend Sites** (`frontend_sites`). Publish with `ensureFrontendSiteOrigin:true` when the widget is on (also for `publishMode=static`) so the display Origin is registered. Independent of CRM Option B. When on: hide local header Sign-In stubs; `/auth/login` + `/account` must route to my via `CzMember.login` / `openPortal` (or `{memberOrigin}/member/login|member` + `return_to`) — do not keep a parallel fake form as the primary path.

## 5. Publish to Cloudflare edge
1. **Default go-live (light/auto / image-or-copy redeploy)**: call `deploy_publish_site` with wizard params only. Do **not** run `astro check` / `webdesign_audit_*` unless this turn is user-forced **full**.
2. **Full go-live only**: run `npx astro check` and `webdesign_audit_seo_geo` (fix hard fails) before publish.
3. Domain: empty → default `*.workers.dev` / `*.pages.dev`; or subdomain under `cf.zones`.
4. **`deploy_publish_site`** (`siteKey`, `domain`, `confirm: true`): cms → workers + FrontendSite；static → pages（forum/qa 仍 workers）。When member auth widget is enabled, also pass `ensureFrontendSiteOrigin` so static Origins enter the allowlist.
5. After CMS edits online: expect webhook → `/api/revalidate` with **changed** `collections`/`paths` (partial). Use `purge=all` only for full bust.
