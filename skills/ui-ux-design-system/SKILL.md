---
name: ui-ux-design-system
description: 商业级前端 UI/UX 审美与反“AI 廉价味”设计系统规范（对标 Stripe / Linear / Vercel / Apple 编辑美学）。在设计、重构或美化任何 Astro 站点页面、配色与组件前必读。
---

# 商业级 UI/UX 设计系统与反“AI 廉价味”铁律

本规范旨在确保生成的网站达到现代高端 SaaS / 旗舰品牌水准，**彻底消灭廉价“AI 生成感”**。

## 1. 反 AI 俗套黑名单（严禁触犯）
- **严禁使用 Emoji 充当 UI 图标或徽章**：禁止在按钮、导航、特性卡片、状态标签中出现 🚀、💡、✨、🔥、✅ 等 Emoji，**全部统一使用 `@lucide/astro` 矢量线性图标**（统一 `class="size-4"` 或 `size-5`）。
- **严禁滥用高饱和紫蓝/粉紫霓虹渐变背景**：不要给 Hero、按钮、卡片随意套 `bg-gradient-to-r from-purple-600 via-pink-500 to-blue-500`；背景以克制的中性灰阶为主，主色仅用于 CTA 按钮、选中态与关键数据点缀。
- **严禁纯黑 `#000000` 与死板重阴影**：暗色区块使用柔和的深石板/炭灰（`bg-slate-950` / `bg-zinc-900`），卡片阴影使用克制的 `shadow-xs hover:shadow-md` 或 `ring-1 ring-black/5`。
- **严禁机械重复同构三列卡片**：全页不得从头到尾全部是“居中标题 + 三个一模一样的图标白卡片”堆叠；必须在不同章节交替使用 Bento 网格、左右非对称分栏、数据指标条、紧凑表格与沉浸图文块。
- **严禁出现裂图或比例失调**：严禁引用不存在的本地图片路径或不可靠外链；所有图片必须显式声明 `aspect-*`（如 `aspect-4/3`、`aspect-video`）与 `object-cover rounded-xl`。

## 2. 60-30-10 配色法则与表面层级
- **60% 呼吸画布**：浅色模式用柔和灰白 `bg-base-100` / `bg-slate-50/60`，保持高阅读舒适度。
- **30% 结构层次**：容器卡片、侧边栏、页脚用 `bg-white` + `border border-base-300/70` 或 `bg-base-200/50` 形成柔和层级对比。
- **10% 品牌主强调色**：在 `src/styles/global.css` 中通过 DaisyUI v5 `@plugin "daisyui/theme"` 统一声明 `--color-primary` 与 `--color-secondary`，页面中使用 `btn-primary`、`text-primary`、`bg-primary/10` 语义类。

## 3. 字体排版与视觉层级公式
- **现代无衬线字体栈**：`Inter, "Plus Jakarta Sans", system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`。
- **标题字阶与字距**：
  - `H1`（全页唯一）：`text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]`
  - `H2`（章节主标题）：`text-2xl sm:text-3xl font-bold tracking-tight`
  - `H3`（卡片/小节标题）：`text-lg font-semibold tracking-tight`
  - 正文长文统一包裹 `prose prose-slate max-w-none leading-relaxed`。
- **呼吸留白**：章节间距默认 `py-16 sm:py-24`，主内容容器统一 `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`。

## 4. 微交互与交付前自检
- 每个可点击元素必须有明确的 `transition-all duration-200`、`hover:` 与 `focus-visible:ring-2` 状态。
- 交付前必须调用 **`webdesign_audit_ui_quality`** 与 **`webdesign_audit_seo_geo`** 双体检工具，修复所有扣分项与潜在裂图后再向用户汇报。
