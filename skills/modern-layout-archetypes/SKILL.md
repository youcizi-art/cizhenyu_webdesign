---
name: modern-layout-archetypes
description: Modern layout building-block patterns and static/dynamic separation guidance covering 8 site types (B2B, news media, indie blog, light forum, Q&A knowledge base, affiliate review shopping, single-page landing, custom).
---

# Multi-Type Site Layout Archetypes

Per the site type locked in `site-build-blueprint`, pick the matching modern layout rhythm and component structure to avoid every site looking the same.

## 1. Shared homepage visual rhythm formula
Strong sites guide the eye with density alternation + column-count changes:
1. **Sticky top nav**: `sticky top-0 z-40 bg-base-100/80 backdrop-blur-md border-b border-base-300/60`.
2. **High-recognition Hero**: from the reference template, use “7/5 asymmetric split”, “centered editorial headline + wide visual frame below”, or “dark-anchor hero”.
3. **Trust / stats strip**: compact 4-column key numbers (`tabular-nums`) or partner/industry logo band.
4. **Core content stage (Bento / category gallery / feed)**: structure varies by site type (see below).
5. **Deep value / case contrast**: alternating image-text columns or structured “challenge → solution → quantified outcome” cards.
6. **GEO authority Q&A (`<GeoAnswer />` + collapsible FAQ)**: place an objective conclusion summary and foldable FAQ in the hero or mid/late page.
7. **Strong closing CTA + structured multi-column footer**.

## 2. Type-specific high-quality component patterns

### A. B2B brand & trade site (`b2b`)
- **Product hub**: left category filter tree + right high-clarity product cards (SKU badge, key benefit tags, quick inquiry CTA).
- **Product detail**: left media / right params (top multi-image gallery + key benefits + inquiry CTA); below, tabs for “specs `<SpecTable />` / applications / OEM / downloads”.

### B. News portal / industry media (`news`)
- **Hero focus matrix**: left 8-col large cover headline + right 4-col “today’s ticker / hot ranking” compact timeline list.
- **Channel strip**: top category pill nav + magazine-style multi-column article stream (author, read time, content-type tags) + sticky subscribe / hot topic cards on the right.

### C. Indie blog / digital garden (`blog`)
- **Minimal publishing aesthetic**: single centered restrained column (`max-w-3xl`), emphasizing title, publish date, series, and tag capsules.
- **Detail experience**: body uses `prose prose-lg`; on wide screens, sticky TOC on the right plus prev/next reading guides.

### D. Light forum / interest community (`forum`)
- **Compact high-efficiency feed**: left board/node nav + middle topic list (avatar placeholder, title, board tag, reply count, activity time) + right “new topic” button and community notice card.
- **Member interaction routes**: `/auth/login`, `/account`, and post forms follow no-cache dynamic policy (`noStore={true}`), wired to CMS member auth and collection write policies.

### E. Q&A community / knowledge base (`qa`)
- **Ask & accept structure**: prominent top search + “Ask a question” CTA; lists clearly show “answer count / accepted mark / topic tags”.
- **Detail GEO boost**: best answer pinned and highlighted (green verified border) with automatic `QAPage` / `FAQPage` structured data.

### F. Affiliate review / shopping guide (`affiliate`)
- **Top comparison table**: below the hero, a horizontal comparison matrix (star rating, key pros/cons, audience fit, prominent outbound buy CTA with `rel="sponsored nofollow noopener"`).
- **Single-product review card**: clear Pros / Cons two-column red-green semantic boxes + objective measured conclusion.

### G. Single-page / high-conversion landing (`landing`)
- **Single-page narrative loop**: smooth-scroll top anchors (`scroll-smooth`) chain Hero → pain-point contrast → Bento features → testimonials → plan/pricing comparison → FAQ → bottom lead form, with zero distracting page jumps.

## 3. Zero broken-image media rules
- If the user has not uploaded real photos, **never invent fictional `/images/xxx.jpg` paths**.
- Prefer real assets already in `seed/media/`, or fill visual areas with refined **SVG geometry / product parameter cards / mini dashboard UI skeletons**, so the page opens with 100% unbroken images.
