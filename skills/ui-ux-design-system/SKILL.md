---
name: ui-ux-design-system
description: 商业旗舰级前端 UI/UX 审美与反“AI 廉价味”可执行设计规范（对标 Stripe / Linear / Vercel / 顶级出海品牌官网）。在设计、重构或美化任何 Astro 站点页面、配色与组件前必读。
---

# 商业旗舰级 UI/UX 设计系统与可执行交付标准

本规范的目标是确保首轮构建出来的网站就具备**一线商业品牌官网水准**，严禁交出简陋的默认骨架或廉价 AI 模板。

## 0. Content vs Skin（最高优先级，与 CMS 一键注入对齐）

| 层 | 放哪里 | 可否硬编码在 `.astro` |
| --- | --- | --- |
| **Content（业务文案）** | `seed/*.json`（叙事块走 `content_block`；产品/文章/FAQ 等走对应集合） | **禁止**大段营销双语串 |
| **Skin（结构与视觉）** | `src/pages/**`、`src/components/**`、`src/styles/**` | 可以：章节节奏、栅格、动效、按钮标签等 UI chrome |

- 首页章节**结构**在 Astro；章节文案来自 seed/loader（启用 `content_block` 时用 `loadContentBlocks()`）。
- 静态期保持 `dataSource: "mock"`；写齐 seed 后即可一键 CMS 灌入。
- **按站点类型选节奏**：先读 `site-build-blueprint` + 模板 `agentBuildGuide` + `modern-layout-archetypes`；**禁止**把 B2B 产品/案例首页硬套到 news/blog/forum/qa。

## 1. 强制交付红线（违反任一条即不合格）
1. **严禁保留 starter 默认骨架与演示品牌**：重写视觉 Skin，用本站 seed 驱动首页；清除 PrecisionTech / FlowPulse / PulseWire 等占位品牌。
2. **导航栏 100% 零 404**：`site.config.json` 与 `seed/nav_menu*.json` 同源；内页内容来自 seed。
3. **严禁 Emoji 充当 UI 图标**：统一 `@lucide/astro`。
4. **严禁廉价高饱和紫粉霓虹渐变**；背景遵循 60-30-10。
5. **严禁裂图与无视觉重心**。

## 2. 首页视觉节奏（按站点类型）

### 2.1 B2B / Landing（content_block 时 ≥6 段）
顶栏 → Hero(`hero`) → 信任指标 → Bento(`features`) → 产品/案例或证言（实体 loader）→ FAQ → 收口 CTA(`cta`)。

### 2.2 News / Affiliate
- **News**：头条 + 快讯 + 频道 + 深度列表；栏目标题/订阅 CTA 走 `content_block`，正文走 `article` / `flash_news`。
- **Affiliate**：方法论 Hero + 对比矩阵 + 单品/榜单 + FAQ；Hero/收口走 `content_block`，单品走 `offer` / `roundup`。

### 2.3 Blog / QA / Forum
跟随 `modern-layout-archetypes` 与类型 checklist；实体必须 loader 取数；不强制 B2B 七段式。

## 3. 配色 Token、字体与呼吸感
- DaisyUI 主题绑定蓝图主辅色；章节 `py-16 sm:py-24`；卡片微质感与细边框。

## 4. 交付前必跑门禁
1. `npx astro check`
2. `webdesign_audit_ui_quality`
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`
