---
name: ui-ux-design-system
description: Floor/Reflex/Finish gate clarifier only. When site-build-blueprint exists, do not use as a first-pass aesthetic brief.
---

# UI gates (clarifier)

With `site-build-blueprint`: **Material → Composition → Floor** win. Open this file only to interpret audit tiers or when Floor fails.

Canon: `docs/AGENT_CANON.md`. Content landing: `content-data-path`.

## Floor (blocks ship — `allPassed=false`)

1. No starter demo brands (Replace Brand / PrecisionTech / FlowPulse / PulseWire / …).
2. Zero nav 404s; nav from `seed/nav_menu_item.json` only.
3. No title-only homepage modules; enabled list entities need detail body + live `[slug]` (no stub-kill).
4. No emoji-as-UI (`@lucide/astro`); no purple-pink neon stacks; brand via `brand-tokens` / DaisyUI vars.
5. No broken images (real media, photo deal + `[data-wd-slot]`, or geometric slots).
6. No eyebrow / tracked-uppercase promo chips by default.
7. Affiliate outbound: `rel="sponsored nofollow noopener"`.

## Reflex (waive with reason)

- Avoid `transition-all`; no nested cards; no single primary-colored word stuffed in H1; hero ≤ title + one line + CTA.

## Finish (non-blocking)

- `:focus-visible`, `prefers-reduced-motion`; display/body from blueprint tokens (avoid Inter/Roboto monopoly).

## Delivery gates (user-forced full only)

1. `npx astro check`
2. `webdesign_audit_ui_quality` (`includeRender=true` when preview up; fix Floor ≤2 rounds)
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`

Light/auto skips this suite; still lands Content for edits this turn. Stub/demo-brand debt is handled on blueprint build or explicit full — not by upgrading every auto turn.
