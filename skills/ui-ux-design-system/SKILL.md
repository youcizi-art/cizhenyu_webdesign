---
name: ui-ux-design-system
description: 商业旗舰级前端 UI/UX 审美与反“AI 廉价味”可执行设计规范（对标 Stripe / Linear / Vercel / 顶级出海品牌官网）。在设计、重构或美化任何 Astro 站点页面、配色与组件前必读。
---

# 商业旗舰级 UI/UX 设计系统与可执行交付标准

本规范的目标是确保首轮构建出来的网站就具备**一线商业品牌官网水准**，严禁交出简陋的默认骨架或廉价 AI 模板。

## 1. 强制交付红线（违反任一条即不合格）
1. **严禁保留 starter 默认骨架与工业占位文案**：必须彻底重写 `src/styles/global.css`、`SiteHeader.astro`、`SiteFooter.astro` 与 `src/pages/[locale]/index.astro`，做到视觉层次、字体节奏、配色体系与业务主题/参考站高度匹配。
2. **导航栏 100% 零 404**：`src/data/site.config.json` 中 `navigation[]` 的每一个链接，都必须在 `src/pages/[locale]/` 下存在对应列表页与详情页，且所有内页必须填充贴合当前业务主题的真实多语种内容（严禁空页面或默认示例文案残留）。
3. **严禁 Emoji 充当 UI 图标**：全部统一使用 `@lucide/astro` 矢量线性图标（`size-4` / `size-5`）。
4. **严禁廉价高饱和紫粉霓虹渐变**：严禁 `from-purple-600 via-pink-500 to-blue-500`；背景遵循 60-30-10 克制法则，用 `bg-slate-950` / `bg-base-100` / `bg-base-200/40` 建立明暗节奏对比。
5. **严禁裂图与无视觉重心**：禁止引用不存在的本地图片；没有实拍图时，用精致的**结构化 UI 仪表盘卡片 / 数据指标 Bento 卡片 / 矢量架构示意图**作为 Hero 右侧视觉锚点，禁止空洞纯文字堆砌！

## 2. 旗舰首页 7 段式黄金视觉节奏（至少落地 6 段）
首页 `src/pages/[locale]/index.astro` 禁止从头到尾都是同构 3 列白卡片，必须按以下节奏交替排布：
1. **玻璃态吸顶顶栏（`SiteHeader.astro`）**：`sticky top-0 z-50 border-b border-base-200/80 bg-base-100/85 backdrop-blur-xl`，左侧真实 Logo（若蓝图已上传 `logoPath` 则直接渲染 `<img>`）+ 品牌名，中部清晰导航，右侧语言切换 + 醒目主 CTA 按钮。
2. **高对比非对称首屏 Hero（左 7 右 5 或深色旗舰 Hero）**：
   - 左侧：克制行业 Pill 徽标 + `text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]` 强冲击力 H1 + 精准价值主张 + 双 CTA（主 CTA `btn-primary shadow-md` + 次 CTA `btn-outline`）+ 简短信任背书行。
   - 右侧：高质感视觉锚点卡片（如核心指标仪表盘、服务交付链路可视化卡片、或带 `aspect-4/3` 的品牌主视觉卡片，搭配 1px 细腻边框 `ring-1 ring-black/5` 与柔和光晕）。
3. **4 列信任数据指标条（Trust Metrics Bar）**：紧贴首屏下方，使用高对比大号数字（`text-3xl sm:text-4xl font-extrabold text-primary`）呈现核心量化实力（服务客户数、交付周期、覆盖国家/地区、核心增长率等）。
4. **不等宽 Bento Grid 核心能力/解决方案矩阵**：采用 `grid-cols-1 md:grid-cols-12`（如 `col-span-7` + `col-span-5`、下排 `col-span-5` + `col-span-7`）打破单调三列，每张卡片配有独立图标徽章、清晰痛点/方案对比或微交互标签。
5. **精选产品 / 服务套餐 / 标杆案例对比展示区**：浅灰底色（`bg-base-200/40`）形成章节视觉分割；展示核心产品/服务卡片与量化成果案例卡片，带直达详情页链接（零 404）。
6. **权威洞察 + 结构化 FAQ 折叠区**：左侧放核心指南/洞察文章列表与 `<GeoAnswer />` 权威结论摘要，右侧或下方配可展开 `collapse-plus` FAQ 列表（同步输出 `FAQPage` JSON-LD）。
7. **深色高转化收口 CTA Banner + 多列页脚**：采用 `bg-slate-950 text-white` 形成强对比视觉收口，突出预约评估/获取方案主按钮，衔接 4 列现代商业页脚。

## 3. 配色 Token、字体与呼吸感规范
- **全局主题注入**：在 `src/styles/global.css` 声明现代字体栈 `Inter, "Plus Jakarta Sans", system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`，并用 `@plugin "daisyui/theme"` 或 `:root` 绑定蓝图主色 `--color-primary` 与辅色 `--color-secondary`。
- **呼吸留白**：章节统一 `py-16 sm:py-24`，主容器统一 `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`。
- **卡片微质感**：`rounded-2xl border border-base-200/90 bg-base-100 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200`。

## 4. 交付前必跑三重门禁
1. `npx astro check` — 零 TypeScript / Astro 语法错误；
2. `webdesign_audit_ui_quality` — 必须通过**零 404 导航路由校验**、**首页章节重构校验**、反 Emoji 与零裂图校验；
3. `webdesign_audit_seo_geo` — 验证多语种 hreflang、Schema JSON-LD 与 `/llms.txt`。
