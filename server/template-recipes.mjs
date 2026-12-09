/**
 * Manus 风格视觉参考模板卡片库（Design Recipes）。
 * 底层统一复用 astro-site-starter 内核，通过结构化版式配方约束 Agent 生成风格鲜明且无“AI 廉价味”的 B2B 网站。
 */

export const TEMPLATE_RECIPES = [
  {
    id: 'precision-industrial',
    name: '精密重工旗舰',
    subtitle: '硬朗工业栅格 · 数据指标首屏 · 参数表优先',
    badge: '制造业推荐',
    industries: ['industrial-machinery', 'electronics-hardware'],
    previewTheme: {
      bg: '#0f172a',
      surface: '#1e293b',
      primary: '#2563eb',
      accent: '#f97316',
      heroStyle: 'dark-split',
    },
    layoutHighlights: [
      '深色精密科技感首屏，左侧核心定位与双 CTA，右侧设备视觉与关键公差/产能数据卡片',
      '首屏下方紧跟 4 列工厂实力数据条（成立年份、厂房面积、年产能、全球服务国家）',
      '产品中心采用左侧分类树 + 右侧规格摘要卡片；详情页首屏直出 <SpecTable /> 与询盘表单',
    ],
    agentDesignPrompt: `【视觉参考模板：精密重工旗舰 (precision-industrial)】
- 整体调性：精密工程感、稳重克制，主界面采用干净浅灰/白底（slate-50/white）承载长文与参数表，首屏 Hero 与底部转化横幅采用深石板色（slate-950）形成高对比视觉锚点。
- 首屏结构：双栏非对称布局（左 7 右 5），左侧放清晰 H1 + 一句话工业价值主张 + 「获取技术报价 / 浏览产品中心」双按钮；右侧放产品/车间主图与 2-3 个悬浮参数指标徽章。
- 产品与参数：突出 <SpecTable /> 斑马纹规格表、认证标签与 PDF 选型手册下载入口，避免花哨渐变或无意义装饰动画。`,
  },
  {
    id: 'clean-medtech',
    name: '洁净医疗与生命科学',
    subtitle: '高留白临床质感 · 玻璃态卡片 · 严谨文献排版',
    badge: '医疗/科研推荐',
    industries: ['medical-lifescience'],
    previewTheme: {
      bg: '#f8fafc',
      surface: '#ffffff',
      primary: '#0369a1',
      accent: '#10b981',
      heroStyle: 'clean-center',
    },
    layoutHighlights: [
      '柔和极简浅色画布，大呼吸留白（py-20+）与细微边框（border-slate-200/80）',
      '首屏下方设置临床应用领域 3 列卡片与合规资质说明条',
      '核心页面首屏嵌入 <GeoAnswer /> 客观技术摘要，产品页侧重临床价值与资料下载',
    ],
    agentDesignPrompt: `【视觉参考模板：洁净医疗与生命科学 (clean-medtech)】
- 整体调性：极简洁净、高信任度、低饱和冷色调，画布以柔和白/浅冰蓝（#f8fafc）为主，圆角统一 rounded-2xl，阴影克制。
- 首屏结构：居中或左文右图洁净版式，主标题采用 tracking-tight 无衬线大字，顶部附带简洁的行业定位 Pill 标签。
- 内容排版：强调临床应用场景、质量标准与严谨的技术问答（FAQ + GeoAnswer），长文全部使用 Tailwind Typography prose-slate 出版级排版。`,
  },
  {
    id: 'global-oem-catalog',
    name: '高转化外贸选品画册',
    subtitle: '类目直达金刚区 · 高密度产品卡 · OEM 定制流程',
    badge: '外贸出口推荐',
    industries: ['global-oem-supply', 'industrial-machinery'],
    previewTheme: {
      bg: '#ffffff',
      surface: '#f1f5f9',
      primary: '#1e3a8a',
      accent: '#d97706',
      heroStyle: 'catalog-grid',
    },
    layoutHighlights: [
      '顶部附带简洁全球服务公告条（支持多语种切换与一键询盘按钮）',
      '首页高优先级展示「核心产品分类入口 + 热门型号画册网格」，减少买家点击路径',
      '内置「4 步 OEM/ODM 定制流程时间轴」与底部高转化快速报价区块',
    ],
    agentDesignPrompt: `【视觉参考模板：高转化外贸选品画册 (global-oem-catalog)】
- 整体调性：高效清晰的外贸 B2B 选品体验，藏青主色搭配琥珀金点缀 CTA，信息密度均衡，方便海外采购商 30 秒内找到产品并询盘。
- 首页编排：紧凑首屏 Banner → 热门分类入口卡片 → 精选产品 3-4 列画册网格（每卡带型号/一句话卖点/立即询盘链接）→ OEM/ODM 4 步定制流程 → 工厂实拍与信任指标 → 快速报价表单。
- 详情页：强化多图展示区、MOQ/交期/包装说明与右侧吸顶询盘引导卡片。`,
  },
  {
    id: 'modern-b2b-solution',
    name: '现代科技与 Bento 网格',
    subtitle: 'Bento 便当盒布局 · 方案对比卡 · 现代 SaaS 质感',
    badge: '硬件/科技推荐',
    industries: ['electronics-hardware', 'b2b-saas-services'],
    previewTheme: {
      bg: '#fafafa',
      surface: '#ffffff',
      primary: '#4f46e5',
      accent: '#06b6d4',
      heroStyle: 'bento-modern',
    },
    layoutHighlights: [
      '参考 Linear / Vercel 风格：极细 1px 边框、微弱点阵背景与 Bento Grid 核心优势卡片矩阵',
      '行业解决方案采用可切换卡片布局，清晰对应「行业痛点 → 技术方案 → 推荐产品」',
      '客户案例突出量化结果指标徽章与可读性极佳的卡片层级',
    ],
    agentDesignPrompt: `【视觉参考模板：现代科技与 Bento 网格 (modern-b2b-solution)】
- 整体调性：现代科技 SaaS / 精密电子美学（参考 Linear / shadcn 风格），大量中性 zinc/slate 灰阶配单一主强调色，禁止廉价彩虹渐变。
- 首页编排：居中大标题 Hero（配克制的微弱径向光晕与核心产品/架构展示框）→ Bento Grid 不等宽核心能力矩阵 → 行业解决方案对比区 → 精选产品/案例双栏区 → 简洁 FAQ 与页脚 CTA。`,
  },
  {
    id: 'green-energy-tech',
    name: '新能源与可持续材料',
    subtitle: '全幅场景首屏 · 绿色指标面板 · 全球项目案例',
    badge: '能源/化工推荐',
    industries: ['chemical-energy'],
    previewTheme: {
      bg: '#f8faf9',
      surface: '#ffffff',
      primary: '#059669',
      accent: '#0ea5e9',
      heroStyle: 'eco-banner',
    },
    layoutHighlights: [
      '通透宽幅首屏搭配自然生态绿与深石板文字，传递可持续与技术创新形象',
      '突出碳减排/能效指标卡、下游应用行业网格与 TDS/MSDS 资料下载入口',
      '案例详情突出项目规模、落地国家与环保效益数据',
    ],
    agentDesignPrompt: `【视觉参考模板：新能源与可持续材料 (green-energy-tech)】
- 整体调性：自然科技感，以深祖母绿（emerald-600/700）与温和石板灰构建清爽视觉体系，避免刺眼荧光绿。
- 首页编排：宽幅场景首屏 + 关键能效/环保指标条 → 应用行业领域网格 → 核心产品/材料目录 → 标杆项目案例 → 技术资料/白皮书下载横幅。`,
  },
  {
    id: 'editorial-authority',
    name: '行业智库与高端咨询',
    subtitle: '瑞士编辑网格 · 长文权威背书 · 强 GEO 问答结构',
    badge: '企业服务推荐',
    industries: ['b2b-saas-services', 'medical-lifescience'],
    previewTheme: {
      bg: '#ffffff',
      surface: '#f8fafc',
      primary: '#0f172a',
      accent: '#2563eb',
      heroStyle: 'editorial-grid',
    },
    layoutHighlights: [
      '强排版层级与瑞士国际主义细线网格，突出品牌权威度与专业洞察',
      '深度整合客户案例（挑战/方案/成果）、行业研究文章与白皮书下载',
      '每个核心栏目顶部设置高信息密度 <GeoAnswer /> 结论卡片，最大化 AI 搜索引用率',
    ],
    agentDesignPrompt: `【视觉参考模板：行业智库与高端咨询 (editorial-authority)】
- 整体调性：极简高端杂志与咨询机构风格，以深墨黑（slate-900）+ 干净白底 + 精准单一强调色构成极高阅读舒适度。
- 首页编排：大字号编辑感首屏与核心观点摘要 → 客户案例精选（强调挑战/方案/量化结果）→ 行业解决方案目录 → 深度洞察与购买指南文章列表 → 预约顾问咨询区块。`,
  },
];

export function getTemplateRecipe(recipeId) {
  return TEMPLATE_RECIPES.find((t) => t.id === recipeId) || null;
}
