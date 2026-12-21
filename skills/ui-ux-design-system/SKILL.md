---
name: ui-ux-design-system
description: 商业旗舰级前端 UI/UX 审美与反“AI 廉价味”可执行设计规范（对标 Stripe / Linear / Vercel；门禁分档借鉴 Hallmark Floor/Reflex/Finish）。在设计、重构或美化任何 Astro 站点页面、配色与组件前必读。
---

# 商业旗舰级 UI/UX 设计系统与可执行交付标准

本规范的目标是确保首轮构建出来的网站就具备**一线商业品牌官网水准**，严禁交出简陋的默认骨架或廉价 AI 模板。

## 0. Content vs Skin

| 层 | 放哪里 | 可否硬编码在 `.astro` |
| --- | --- | --- |
| **Content（业务文案）** | `seed/*.json`（叙事块走 `content_block`；产品/文章/FAQ 等走对应集合） | **禁止**大段营销双语串 |
| **Skin（结构与视觉）** | `src/pages/**`、`src/components/**`、`src/styles/**` | 可以：章节节奏、栅格、动效、按钮标签等 UI chrome |

- 首页章节**结构**在 Astro；章节文案来自 seed/loader（启用 `content_block` 时用 `loadContentBlocks()`）。
- 静态期保持 `dataSource: "mock"`；写齐 seed 后即可一键 CMS 灌入。
- **按站点类型选节奏**：先读 `site-build-blueprint` + 模板 `agentBuildGuide` + `modern-layout-archetypes`；**禁止**把 B2B 产品/案例首页硬套到 news/blog/forum/qa。

## 1. 门禁分档（Floor / Reflex / Finish）

`webdesign_audit_ui_quality` 按三档报告；**仅 Floor 失败会令 `allPassed=false`**。

### 1.1 Floor（不可豁免）
1. **严禁保留 starter 演示品牌**：清零 PrecisionTech / FlowPulse / PulseWire 等；首页章节达到类型最低数量。
2. **导航零 404** + `seed/nav_menu*.json` 与 `site.config.json` 同源。
3. **严禁 Emoji 充当 UI 图标**（`@lucide/astro`）。
4. **严禁紫粉霓虹渐变**；品牌色走 DaisyUI theme / CSS 变量。
5. **零裂图**；缺图时用几何/参数卡等视觉占位，禁止虚构图片路径。
6. **禁止 Eyebrow**（小字 + tracking + uppercase）与 **追踪大写标签**。
7. 联盟站外链必须 `rel="sponsored …"`（类型要求时）。

### 1.2 Reflex（默认陋习，可记理由豁免）
- **`transition-all` / `transition: all`**（改用 `transition-colors` / `shadow` / `transform`）。
- 标题内单彩色强调词（`<span class="text-primary">` 塞进 H1）。
- 卡片套卡片。
- 首屏 Hero 文案过载（约 >90 词）→ 压到：**标题 + 一句支撑 + CTA**。

### 1.3 Finish（工艺加分，不挡上线）
- `:focus-visible`、`prefers-reduced-motion` 回退。
- 避免 Inter/Roboto 等默认 AI 字体栈独占；按蓝图 `visualContract` 配置展示/正文字体对。

## 2. 视觉契约与确定性样式系统（`brand-tokens.css`）

蓝图可选手动 **灵感风格包**（`stylePackId`）：映射主辅色 + `visualContract`，编译后写入短 `DESIGN.md` / `src/data/design-brief.md` 供 Agent 读取。**禁止**整份粘贴第三方 DESIGN.md 原文或照抄商标资产。

蓝图编译器已在构建前确定性生成 `src/styles/brand-tokens.css`（挂载于 `global.css`）与 `src/data/design-tokens.json`，并将 `<html data-theme="brand">` 绑定为基于 OKLCH 推导的完整色阶与字体系统。**严禁散落硬编码十六进制色值覆盖主题。**

| 维度 | 预编译资产 / 实用类 | 工程使用规范 |
| --- | --- | --- |
| 色彩与画布 | `@plugin "daisyui/theme" { name: "brand" }` · `.wd-hero-surface` | `surfaceMode: contrast-hero` 时首屏使用 `.wd-hero-surface` 深色锚点，正文区使用 `bg-base-100`；`dark` 为全站暗黑旗舰 |
| 字体配对 | `--font-display` / `--font-body` / `--font-mono` + `BaseLayout` 自动 CDN 外链 | 标题自动应用 `font-display` 与紧字距；数字指标与参数表必加 `tabular-nums` |
| 表面肌理 | `.wd-surface-texture` | 按蓝图自动切换纯净留白 / 瑞士 1px 细线 / 工程点阵 / 纸张噪点 |
| 物理缓动 | `--wd-ease-out` · `--wd-dur-micro/short/long` · `.wd-card-interactive` | 借鉴 Emil Kowalski 动效法则：仅动画 `transform` / `opacity` / `colors`，严禁 `transition-all` |
| 摄影材质槽 | `[data-wd-slot]` / `WdVisualSlot.astro` / `WdSignatureFrame.astro` | 缺实拍图时可调 `webdesign_search_open_photos` 选用 Wikimedia 开源合规摄影（页脚署名），套 `[data-wd-slot]` 施加主题色调滤镜；或用 `WdSignatureFrame` 呈现精密指标展台 |

## 3. 构建节奏（Hero-first）

1. 先检查预编译的 `brand-tokens.css` 与 Header，再**单独完成首屏 Hero**（品牌名英雄级可见；标题不过压品牌；一句支撑 + 主 CTA；**必须完整落入 1280×800 首屏折叠线内**）。
2. 再铺其余章节；章节节奏跟站点类型与蓝图防趋同变体签，不把 B2B 七段式硬套到所有站点。
3. 缺实拍图时严禁编造本地图片路径或盗链商业图库；优先使用 `webdesign_search_open_photos` 合规摄影 + `[data-wd-slot]` 或 `WdSignatureFrame`。

### 3.1 B2B / Landing（content_block 时 ≥6 段）
顶栏 → Hero(`hero`) → 信任指标 → Bento(`features`) → 产品/案例或证言（实体 loader）→ FAQ → 收口 CTA(`cta`)。

### 3.2 News / Affiliate
- **News**：头条 + 快讯 + 频道 + 深度列表。
- **Affiliate**：方法论 Hero + 对比矩阵 + 单品/榜单 + FAQ。

### 3.3 Blog / QA / Forum
跟随 `modern-layout-archetypes` 与类型 checklist；实体必须 loader 取数。

## 4. 交付门禁（仅完整链路 / 上线前）

边聊边改默认跟本回合 **pipeline**（自动判定或用户强制）：**light** 改完即停；**full** 或上线前再跑下列门禁。

1. `npx astro check`
2. `webdesign_audit_ui_quality`（Floor 必须全过；仅 full 且确需渲染体检时传 `includeRender=true` / `includeCraft=true`——**不要**仅因预览在跑就开浏览器双视口）
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`
5. 有参考站且本回合为 full 构建时：`webdesign_inspect_reference_site` → 阅读 `designBrief.actionablePrompt`（含 `suggestedStylePack` 时优先对齐风格包而非抄站）
6. 若蓝图激活了风格包：阅读 `.agents/skills/site-build-blueprint/DESIGN.md`；`webdesign_audit_ui_quality` 的 Finish 档含风格包符合度（不挡上线）
