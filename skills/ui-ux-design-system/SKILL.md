---
name: ui-ux-design-system
description: Flagship commercial UI/UX gates and anti-“cheap AI look” reference (Floor/Reflex/Finish). When site-build-blueprint exists, blueprint Material→Composition→Floor is the sole aesthetic authority; this skill is for clarification and audit cross-check, not a parallel first-pass brief.
---

# Flagship Commercial UI/UX Design System & Executable Delivery Standards

This spec is a **Floor / Reflex / Finish gate and craft reference**. When the site has `site-build-blueprint/SKILL.md`: **Material (tokens) → Composition → Floor** follows the blueprint; do not run this section and `modern-layout-archetypes` as a second parallel first-pass aesthetic brief.

## 0. Content vs Skin

| Layer | Where it lives | Hardcode in `.astro`? |
| --- | --- | --- |
| **Content (business copy)** | `seed/*.json` (narrative blocks via `content_block`; products/articles/FAQs via their collections) | **Forbidden**: long marketing bilingual strings |
| **Skin (structure & visuals)** | `src/pages/**`, `src/components/**`, `src/styles/**` | Allowed: section rhythm, grid, motion, button labels, and other UI chrome |

- **Orthogonal to pipeline**: `light` / `full` only control change surface and whether full delivery gates run; they **never waive** “business data goes in seed/CMS”. Details in `content-data-path`.
- Homepage section **structure** lives in Astro; section copy comes from seed/loader (use `loadContentBlocks()` when `content_block` is enabled).
- Keep `dataSource: "mock"` in the static phase; once seed is complete, CMS inject can be one-shot.
- **Pick rhythm by site type**: prefer `site-build-blueprint` **Composition (homepage rhythm)**; only consult `modern-layout-archetypes` when the blueprint is missing or Floor fails and needs clarification. **Do not** force the B2B seven-section pattern onto news/blog/forum/qa.

## 1. Gate tiers (Floor / Reflex / Finish)

`webdesign_audit_ui_quality` reports three tiers; **only Floor failures set `allPassed=false`**.

### 1.1 Floor (non-waivable)
1. **No leftover starter demo brands**: clear Replace Brand / PrecisionTech / FlowPulse / PulseWire, etc.; homepage sections must meet the type minimum count.
2. **Zero nav 404s**; runtime nav only from `seed/nav_menu_item.json` (do not use `site.config.navigation`).
2b. **No title-only modules / empty detail shells** — Floor fails if homepage sections are headings without cards/body, or enabled list modules lack detail `content` / live `[slug]` routes. Material/token deal does not waive seed authorship.
3. **No emoji as UI icons** (`@lucide/astro`).
4. **No purple-pink neon gradients**; brand colors via DaisyUI theme / CSS variables.
5. **Zero broken images**; when assets are missing, use geometric/parameter-card visual placeholders — never invent image paths.
6. **No Eyebrow** (small + tracking + uppercase) and **no tracking uppercase labels**.
7. Affiliate outbound links must use `rel="sponsored nofollow noopener"` when the type requires it.

### 1.2 Reflex (default bad habits; may waive with a recorded reason)
- **`transition-all` / `transition: all`** (use `transition-colors` / `shadow` / `transform`).
- Single colored emphasis word inside the title (`<span class="text-primary">` stuffed into H1).
- Cards nested inside cards.
- Hero copy overload (~>90 words) → compress to: **title + one supporting line + CTA**.

### 1.3 Finish (craft bonus; does not block go-live)
- `:focus-visible` and `prefers-reduced-motion` fallbacks.
- Avoid Inter/Roboto-style default AI font stacks monopolizing the page; configure display/body pairs per blueprint `visualContract`.

## 2. Visual contract & deterministic style system (`brand-tokens.css`)

The blueprint may optionally set a manual **inspiration style pack** (`stylePackId`): maps primary/secondary colors + `visualContract`, then compiles a short `DESIGN.md` / `src/data/design-brief.md` for the Agent. **Do not** paste a full third-party DESIGN.md or copy trademark assets.

The blueprint compiler deterministically generates `src/styles/brand-tokens.css` (mounted from `global.css`) and `src/data/design-tokens.json` before build, and binds `<html data-theme="brand">` to a full OKLCH-derived palette and type system. **Never override the theme with scattered hardcoded hex values.**

| Dimension | Precompiled assets / utilities | Engineering usage |
| --- | --- | --- |
| Color & canvas | `@plugin "daisyui/theme" { name: "brand" }` · `.wd-hero-surface` | With `surfaceMode: contrast-hero`, use `.wd-hero-surface` as the dark hero anchor and `bg-base-100` for body; `dark` = full-site dark flagship |
| Font pairing | `--font-display` / `--font-body` / `--font-mono` + `BaseLayout` auto CDN links | Titles auto-apply `font-display` and tight tracking; metrics and param tables must use `tabular-nums` |
| Surface texture | `.wd-surface-texture` | Blueprint switches clean whitespace / Swiss 1px rules / engineering dots / paper noise |
| Motion easing | `--wd-ease-out` · `--wd-dur-micro/short/long` · `.wd-card-interactive` | Follow Emil Kowalski motion rules: animate only `transform` / `opacity` / `colors`; never `transition-all` |
| Photo material slots | `[data-wd-slot]` / `WdVisualSlot.astro` / `WdSignatureFrame.astro` | When real photos are missing, call `webdesign_search_open_photos` for Wikimedia-compliant imagery (footer credit), apply theme tint via `[data-wd-slot]`; or use `WdSignatureFrame` for a precision metrics stage |

## 3. Build rhythm (reference; with blueprint, Composition wins)

1. Consume precompiled `brand-tokens.css` and Header first, then complete the hero per blueprint **Composition · Hero preference** (brand hero-level visible; H1 + one supporting line + primary CTA; **fit within the 1280×800 fold**).
2. Section rhythm follows blueprint Composition homepage rhythm + anti-convergence variant signature; do not invent a second type-specific seven-section pattern.
3. Missing real photos: `webdesign_search_open_photos` + `[data-wd-slot]` / `WdSignatureFrame`; never invent local paths.

Type rhythm details are compiled into blueprint Composition; the following is a fallback summary when no blueprint exists:

### 3.1 B2B / Landing
Sticky nav → Hero → trust → bento → cases/specs → FAQ → CTA + footer.

### 3.2 News / Affiliate
- **News**: headline matrix + ticker + channels + list.
- **Affiliate**: methodology Hero + comparison matrix + single product + FAQ (outbound `rel=sponsored`).

### 3.3 Blog / QA / Forum
Without a blueprint, consult `modern-layout-archetypes`; entities go through the loader.

## 4. Delivery gates (full pipeline / pre-launch only)

Chat-driven edits follow this turn’s **pipeline** (auto-classified or user-forced): **light** stops after the edit (**skip the gate suite and whole-site seed-depth rituals; do not skip Content landing for edits made this turn**); **full** or pre-launch runs the gates below. Auto **must** choose full while Replace-stub / demo brands / title-only / stub-kill detail routes remain. Canon: `docs/AGENT_CANON.md`.

1. `npx astro check`
2. `webdesign_audit_ui_quality` (Floor must fully pass; when **full + preview is available**, pass `includeRender=true` — geometry Floor covers equal-edges / edge-text / fold / collide; repair Floor failures in ≤2 rounds. `includeCraft=true` optional)
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`
5. When a reference site exists and this turn is a full build: `webdesign_inspect_reference_site` → read `designBrief.actionablePrompt` (if `suggestedStylePack` is present, align to the style pack rather than cloning the site)
6. Style packs: `DESIGN.md` is mood summary only; aesthetic authority remains blueprint Composition + tokens. Finish tier includes style-pack conformity (does not block go-live)
