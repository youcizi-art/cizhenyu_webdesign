---
name: ui-ux-design-system
description: 商业旗舰级前端 UI/UX 审美与反“AI 廉价味”可执行设计规范（对标 Stripe / Linear / Vercel；门禁分档借鉴 Hallmark Floor/Reflex/Finish）。只审视觉 Skin，不审业务数据真伪。在设计、重构或美化任何 Astro 站点页面、配色与组件前必读。
---

# 商业旗舰级 UI/UX 设计系统与可执行交付标准

本规范的目标是确保首轮构建出来的网站就具备**一线商业品牌官网水准**，严禁交出简陋的默认骨架或廉价 AI 模板。

## 0. Content vs Skin（最高优先级）

| 层 | 放哪里 | 本 skill / UI 门禁是否审 |
| --- | --- | --- |
| **Content（业务文案与数据）** | `seed/*.json`、CMS | **不审真伪/准确度** — 与视觉优化无关 |
| **Skin（结构与视觉）** | `src/pages/**`、`src/components/**`、`src/styles/**` | **审** — 版式、色板、字体、动效、裂图、AI 廉价样式 |

- 首页章节**结构**在 Astro；章节文案来自 seed/loader（启用 `content_block` 时用 `loadContentBlocks()`）。
- 静态期保持 `dataSource: "mock"`；写齐 seed 后即可一键 CMS 灌入。
- **按站点类型选节奏**：先读 `site-build-blueprint` + 模板 `agentBuildGuide` + `modern-layout-archetypes`；**禁止**把 B2B 产品/案例首页硬套到 news/blog/forum/qa。

## 1. 门禁分档（Floor / Reflex / Finish）

`webdesign_audit_ui_quality` 按三档报告；**仅 Floor 失败会令 `allPassed=false`**（首轮构建与上线硬门禁）。**范围仅限视觉**，不把文案数据是否真实当作 UI 失败原因。

### 1.1 Floor（不可豁免 · 视觉）
1. **严禁保留 starter 演示品牌骨架**：清零 PrecisionTech / FlowPulse / PulseWire 等占位品牌 Skin/首页结构；首页章节达到类型最低数量。
2. **导航零 404** + `seed/nav_menu*.json` 与 `site.config.json` 同源（路由/信息架构，非业务数据真伪）。
3. **严禁 Emoji 充当 UI 图标**（`@lucide/astro`）。
4. **严禁紫粉霓虹渐变**；品牌色走 DaisyUI theme / CSS 变量。
5. **零裂图**；无素材时用几何/参数卡等 **视觉占位**，禁止虚构图片路径。
6. **禁止 Eyebrow**（小字 + tracking + uppercase）与 **追踪大写标签**。
7. 联盟站外链必须 `rel="sponsored …"`（类型要求时）。

### 1.2 Reflex（默认陋习，可记理由豁免）
- **`transition-all` / `transition: all`**（改用 `transition-colors` / `shadow` / `transform`）。
- 标题内单彩色强调词（`<span class="text-primary">` 塞进 H1）。
- 卡片套卡片。
- 首屏 Hero **文案密度**过载（约 >90 词）→ 压到标题 + 一句支撑 + CTA（视觉节奏，不是数据真伪）。

### 1.3 Finish（工艺加分，不挡上线）
- `:focus-visible`、`prefers-reduced-motion` 回退。
- 避免 Inter/Roboto 等默认 AI 字体栈独占；按蓝图 `visualContract` 配置展示/正文字体对。

## 2. 视觉契约（蓝图 `visualContract`）

构建前读取 `site.blueprint.json` → `visualContract`（缺省由编译器按站点类型补齐）：

| 字段 | 含义 |
| --- | --- |
| `fontDisplay` / `fontBody` | 展示字体 / 正文字体角色（写入 global.css，勿散落硬编码） |
| `density` | `airy` \| `balanced` \| `compact` — 章节留白 |
| `radius` | `sharp` \| `soft` \| `pill` |
| `motion` | `none` \| `subtle` \| `moderate`（至少 2–3 处有意动效，除非 `none`） |
| `heroLayout` | `split` \| `centered` \| `fullscreen` \| `editorial` |
| `imagery` | `photo` \| `product` \| `geometric` \| `mixed` — **视觉占位策略**（缺图时几何/参数卡；不评价文案数据） |

## 3. 构建节奏（Hero-first）

1. 先改 token / Header，再**单独完成首屏 Hero**（品牌名英雄级可见；标题不过压品牌；一句支撑 + 主 CTA）。
2. 再铺其余章节；章节节奏跟站点类型，不跟 B2B 七段式硬套。
3. 缺图时按 `imagery` 做视觉占位，禁止裂图路径。

### 3.1 B2B / Landing（content_block 时 ≥6 段）
顶栏 → Hero(`hero`) → 信任指标 → Bento(`features`) → 产品/案例或证言（实体 loader）→ FAQ → 收口 CTA(`cta`)。

### 3.2 News / Affiliate
- **News**：头条 + 快讯 + 频道 + 深度列表。
- **Affiliate**：方法论 Hero + 对比矩阵 + 单品/榜单 + FAQ。

### 3.3 Blog / QA / Forum
跟随 `modern-layout-archetypes` 与类型 checklist；实体必须 loader 取数。

## 4. 交付前必跑门禁
1. `npx astro check`
2. `webdesign_audit_ui_quality`（Floor 必须全过 · **仅视觉**；建议 `includeCraft=true`）
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`（结构接线，非数据真伪裁判）
5. 有参考站时：`webdesign_inspect_reference_site` → 阅读 `designBrief.actionablePrompt`（视觉信号）
