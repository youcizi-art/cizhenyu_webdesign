---
name: ui-ux-design-system
description: 商业旗舰级 UI/UX 门禁与反“AI 廉价味”参考（Floor/Reflex/Finish）。有 site-build-blueprint 时以蓝图 Material→Composition→Floor 为唯一美学权威；本技能作澄清与审计对照，非首轮平行必读。
---

# 商业旗舰级 UI/UX 设计系统与可执行交付标准

本规范是 **Floor / Reflex / Finish 门禁与工艺参考**。当站点已写入 `site-build-blueprint/SKILL.md` 时：**Material（tokens）→ Composition → Floor** 以蓝图为准；不要把本节与 `modern-layout-archetypes` 当作第二套首轮美学 brief 平行执行。

## 0. Content vs Skin

| 层 | 放哪里 | 可否硬编码在 `.astro` |
| --- | --- | --- |
| **Content（业务文案）** | `seed/*.json`（叙事块走 `content_block`；产品/文章/FAQ 等走对应集合） | **禁止**大段营销双语串 |
| **Skin（结构与视觉）** | `src/pages/**`、`src/components/**`、`src/styles/**` | 可以：章节节奏、栅格、动效、按钮标签等 UI chrome |

- **与 pipeline 正交**：`light` / `full` 只控制改动面与是否跑全套门禁；**永不豁免**「业务数据进 seed/CMS」。细则见 `content-data-path`。
- 首页章节**结构**在 Astro；章节文案来自 seed/loader（启用 `content_block` 时用 `loadContentBlocks()`）。
- 静态期保持 `dataSource: "mock"`；写齐 seed 后即可一键 CMS 灌入。
- **按站点类型选节奏**：优先读 `site-build-blueprint` 的 **Composition（homepage rhythm）**；仅在蓝图缺失或 Floor 失败需澄清时再查 `modern-layout-archetypes`。**禁止**把 B2B 七段式硬套到 news/blog/forum/qa。

## 1. 门禁分档（Floor / Reflex / Finish）

`webdesign_audit_ui_quality` 按三档报告；**仅 Floor 失败会令 `allPassed=false`**。

### 1.1 Floor（不可豁免）
1. **严禁保留 starter 演示品牌**：清零 PrecisionTech / FlowPulse / PulseWire 等；首页章节达到类型最低数量。
2. **导航零 404**；运行时导航只认 `seed/nav_menu_item.json`（勿再用 `site.config.navigation`）。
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

## 3. 构建节奏（参考；有蓝图时以 Composition 为准）

1. 先消费预编译 `brand-tokens.css` 与 Header，再按蓝图 **Composition · Hero preference** 完成首屏（品牌英雄级可见；H1 + 一句支撑 + 主 CTA；**落入 1280×800 折叠线**）。
2. 章节节奏跟蓝图 Composition 的 homepage rhythm + 防趋同变体签；不要另开一套类型七段式。
3. 缺实拍图：`webdesign_search_open_photos` + `[data-wd-slot]` / `WdSignatureFrame`；禁止虚构本地路径。

类型节奏细则已编入蓝图 Composition；下列仅作无蓝图时的兜底摘要：

### 3.1 B2B / Landing
Sticky nav → Hero → trust → bento → cases/specs → FAQ → CTA + footer。

### 3.2 News / Affiliate
- **News**：头条矩阵 + 快讯 + 频道 + 列表。
- **Affiliate**：方法论 Hero + 对比矩阵 + 单品 + FAQ（外链 `rel=sponsored`）。

### 3.3 Blog / QA / Forum
无蓝图时再查 `modern-layout-archetypes`；实体走 loader。

## 4. 交付门禁（仅完整链路 / 上线前）

边聊边改默认跟本回合 **pipeline**（自动判定或用户强制）：**light** 改完即停（**跳过门禁套件，不跳过 Content 落点**）；**full** 或上线前再跑下列门禁。

1. `npx astro check`
2. `webdesign_audit_ui_quality`（Floor 必须全过；**full + 预览可用时**传 `includeRender=true`，几何 Floor 含 equal-edges / edge-text / fold / collide；Floor 失败 ≤2 轮修复。`includeCraft=true` 可选）
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`
5. 有参考站且本回合为 full 构建时：`webdesign_inspect_reference_site` → 阅读 `designBrief.actionablePrompt`（含 `suggestedStylePack` 时优先对齐风格包而非抄站）
6. 风格包：`DESIGN.md` 仅为 mood 摘要；美学权威仍是蓝图 Composition + tokens。Finish 档含风格包符合度（不挡上线）
