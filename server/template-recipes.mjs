/**
 * 版式骨架配方库（Layout Recipes）：只定行业结构/转化节奏，不定配色与字体。
 * - previewTheme.heroStyle 仅驱动线框构图；前端预览用中性灰，不把 primary/accent 当皮肤选择。
 * - defaultStylePackId：选中版式时自动套默认气质（皮肤真源在 style-packs）。
 * - layout-custom：结构也交给 Agent 发挥。
 */

export const TEMPLATE_RECIPES = [
  {
    id: 'precision-industrial',
    name: '精密重工旗舰',
    subtitle: '硬朗工业栅格 · 数据指标 · 参数表优先',
    badge: '工业机械专属',
    industries: ['industrial-machinery'],
    previewTheme: { bg: '#0f172a', surface: '#1e293b', primary: '#1d4ed8', accent: '#f97316', heroStyle: 'dark-split' },
    layoutHighlights: [
      '硬朗精密工程质感，突出产能/公差数据指标与设备主视觉',
      '产品详情直出 <SpecTable /> 参数表、ISO/CE 资质标签与询盘转化',
    ],
    agentPromptEn: `Recipe [precision-industrial]: Precision manufacturing trust cues — highlight tolerance/capacity metrics, <SpecTable /> zebra spec tables, ISO/CE badges, PDF brochure downloads, and direct technical quote CTA. Adapt hero media freely (equipment photo, gallery, or video).`,
  },
  {
    id: 'hardware-architectural',
    name: '五金建材工程画册',
    subtitle: '类目直达 · 材质标号 · 批量供货转化',
    badge: '五金建材专属',
    industries: ['hardware-building'],
    previewTheme: { bg: '#ffffff', surface: '#f1f5f9', primary: '#1e3a8a', accent: '#ea580c', heroStyle: 'catalog-grid' },
    layoutHighlights: [
      '首页直出高频五金/建材分类入口与热销型号画册网格，缩短采购路径',
      '内置材质等级（不锈钢/合金标号）、承重测试与 OEM 工程供货流程',
    ],
    agentPromptEn: `Recipe [hardware-architectural]: High-efficiency industrial catalog — surface key category shortcuts, 3-4 column SKU cards with material grade/load ratings, project cases, 4-step OEM bulk fulfillment flow, and sticky quote CTA.`,
  },
  {
    id: 'fashion-lookbook',
    name: '时尚画报与柔性定制',
    subtitle: '高定画报留白 · 面料特写 · 低 MOQ 定制',
    badge: '服装纺织专属',
    industries: ['apparel-textile'],
    previewTheme: { bg: '#fafaf9', surface: '#ffffff', primary: '#18181b', accent: '#b45309', heroStyle: 'editorial-grid' },
    layoutHighlights: [
      '高留白画报感视觉卡片，凸显面料肌理与版型工艺',
      '清晰呈现打样周期、低 MOQ 柔性起订阶梯、环保面料认证与寄样入口',
    ],
    agentPromptEn: `Recipe [fashion-lookbook]: Editorial lookbook + flexible OEM/ODM supply chain — generous whitespace, large visual frames (gallery/video friendly), sampling turnaround, low-MOQ tier table, fabric certifications, and sample request CTA.`,
  },
  {
    id: 'home-living-showcase',
    name: '现代家居生活美学馆',
    subtitle: '温暖空间场景 · 系列画册 · 贴牌定制',
    badge: '家居园艺专属',
    industries: ['home-garden-gifts'],
    previewTheme: { bg: '#fcfcfb', surface: '#f4f4f0', primary: '#0f766e', accent: '#d97706', heroStyle: 'catalog-grid' },
    layoutHighlights: [
      '按使用场景（室内/庭院/礼赠）组织系列画册与产品陈列',
      '突出 Logo/彩盒包装定制、现货快发与季节性电子画册下载',
    ],
    agentPromptEn: `Recipe [home-living-showcase]: Warm spatial lifestyle showcase — organize collections by living/outdoor/gifting scenes, highlight custom logo/packaging options, seasonal catalog download, and wholesale inquiry CTA.`,
  },
  {
    id: 'automotive-parts-pro',
    name: '汽摩精密配件专业站',
    subtitle: '车型适配 · OE 编号清晰 · 性能耐久背书',
    badge: '汽摩配件专属',
    industries: ['auto-moto-parts'],
    previewTheme: { bg: '#0f172a', surface: '#1e293b', primary: '#0f172a', accent: '#dc2626', heroStyle: 'dark-split' },
    layoutHighlights: [
      '突出 OE 编号、适配车型矩阵与质保测试标准',
      '强调耐磨耐温质检数据与海外仓储直发能力',
    ],
    agentPromptEn: `Recipe [automotive-parts-pro]: Performance auto-parts engineering — emphasize OE part numbers, vehicle fitment matrix, durability/QC test metrics, global warehouse fulfillment, and fast RFQ.`,
  },
  {
    id: 'electronics-datasheet',
    name: '电子器件与参数选型站',
    subtitle: 'SKU 快速检索 · 电气规格表 · Datasheet',
    badge: '电子硬件专属',
    industries: ['electronics-hardware'],
    previewTheme: { bg: '#f8fafc', surface: '#ffffff', primary: '#0284c7', accent: '#06b6d4', heroStyle: 'bento-modern' },
    layoutHighlights: [
      '面向硬件工程师优化参数扫读效率，等宽字体呈现型号与电气指标',
      '首屏直达核心器件分类与免费样品申请，详情标配规格表与 PDF 下载',
    ],
    agentPromptEn: `Recipe [electronics-datasheet]: Engineer-first component selector — monospace SKU/electrical specs, Bento component category matrix, application sectors, free sample request CTA, and PDF datasheet center.`,
  },
  {
    id: 'lighting-luminary',
    name: '商业照明与电气光影站',
    subtitle: '明暗光影对比 · 光效防护指标 · 工程案例',
    badge: '照明电气专属',
    industries: ['lighting-electrical'],
    previewTheme: { bg: '#0b1120', surface: '#172033', primary: '#1d4ed8', accent: '#eab308', heroStyle: 'dark-split' },
    layoutHighlights: [
      '强调空间光影层次与商业/工业/市政落地工程案例',
      '内置流明/显指/IP-IK 防护参数表与 IES 配光文件下载',
    ],
    agentPromptEn: `Recipe [lighting-luminary]: Architectural lighting contrast — showcase spatial light projects (gallery/video friendly), lumen/CRI/IP-IK spec tables, IES photometric downloads, and project consultation CTA.`,
  },
  {
    id: 'clean-medtech',
    name: '洁净医疗与生命科学',
    subtitle: '高留白临床质感 · 合规背书 · 严谨文献排版',
    badge: '医疗健康专属',
    industries: ['medical-lifescience'],
    previewTheme: { bg: '#f8fafc', surface: '#ffffff', primary: '#0369a1', accent: '#10b981', heroStyle: 'clean-center' },
    layoutHighlights: [
      '高信任度洁净留白排版，严禁编造虚假注册证号',
      '嵌入 <GeoAnswer /> 客观技术摘要，侧重临床应用与资料下载',
    ],
    agentPromptEn: `Recipe [clean-medtech]: High-trust clinical clarity — clean whitespace, <GeoAnswer /> objective summaries, clinical/lab application workflows, quality standards (never fabricate registration numbers), and literature downloads.`,
  },
  {
    id: 'green-energy-tech',
    name: '新能源与可持续材料',
    subtitle: '宽幅生态视野 · 能效指标 · 全球能源案例',
    badge: '化工能源专属',
    industries: ['chemical-energy'],
    previewTheme: { bg: '#f8faf9', surface: '#ffffff', primary: '#059669', accent: '#0ea5e9', heroStyle: 'eco-banner' },
    layoutHighlights: [
      '自然科技感，突出能效/减碳指标卡与下游应用矩阵',
      '标配 MSDS/TDS 文档下载与全球标杆能源项目案例',
    ],
    agentPromptEn: `Recipe [green-energy-tech]: Clean-tech sustainability — efficiency/decarbonization metrics, downstream industry matrix, global deployment cases, and MSDS/TDS technical downloads.`,
  },
  {
    id: 'packaging-custom-craft',
    name: '定制包材与商用展示站',
    subtitle: '工艺材质矩阵 · 刀版打样流程 · 环保标签',
    badge: '包装印刷专属',
    industries: ['packaging-printing'],
    previewTheme: { bg: '#ffffff', surface: '#f8fafc', primary: '#2563eb', accent: '#10b981', heroStyle: 'catalog-grid' },
    layoutHighlights: [
      '按盒型/材质/印后工艺分类展示并支持快速打样入口',
      '内置 4 步刀版设计与打样流程、环保认证与起订量阶梯',
    ],
    agentPromptEn: `Recipe [packaging-custom-craft]: Custom packaging showcase — box-style/material/finish catalog, 4-step dieline-to-production workflow, eco-material badges, MOQ pricing tiers, and rapid sample inquiry.`,
  },
  {
    id: 'agri-food-natural',
    name: '自然食农与宠物溯源馆',
    subtitle: '有机自然色调 · 原料溯源链路 · 质检贴牌',
    badge: '食农宠物专属',
    industries: ['food-agri-pet'],
    previewTheme: { bg: '#fafaf7', surface: '#ffffff', primary: '#15803d', accent: '#f59e0b', heroStyle: 'eco-banner' },
    layoutHighlights: [
      '自然可信赖供应链形象，重点呈现产地溯源与质检流程',
      '突出包装规格、海外贴牌合作与免费索样入口',
    ],
    agentPromptEn: `Recipe [agri-food-natural]: Traceable natural supply chain — origin-to-delivery 4-step QC traceability, product specs & packaging formats, private-label OEM capability, and sample request CTA.`,
  },
  {
    id: 'editorial-authority',
    name: '行业智库与高端企业服务',
    subtitle: '瑞士编辑网格 · ROI 量化案例 · 强 GEO 结构',
    badge: '企服物流专属',
    industries: ['b2b-saas-services'],
    previewTheme: { bg: '#ffffff', surface: '#f8fafc', primary: '#4f46e5', accent: '#0ea5e9', heroStyle: 'editorial-grid' },
    layoutHighlights: [
      '强排版层级与瑞士细线网格，突出服务权威度与客户 ROI 成果',
      '核心栏目配高信息密度 <GeoAnswer /> 结论卡，提升 AI 搜索引用率',
    ],
    agentPromptEn: `Recipe [editorial-authority]: Executive advisory & SaaS editorial — strong typographic hierarchy, service comparison, challenge-solution-ROI case studies, <GeoAnswer /> blocks, and consultation booking CTA.`,
  },
  {
    id: 'modern-b2b-solution',
    name: '现代通用 Bento 自由架构',
    subtitle: 'Bento 便当盒矩阵 · 通用全能 · 适配自定义',
    badge: '自定义行业专属',
    industries: ['custom'],
    previewTheme: { bg: '#fafafa', surface: '#ffffff', primary: '#2563eb', accent: '#0ea5e9', heroStyle: 'bento-modern' },
    layoutHighlights: [
      '参考 Linear / Vercel 现代美学：1px 极细边框与 Bento 模块化能力矩阵',
      '高度灵活适配任意自定义 B2B 赛道及多类型扩展站点',
    ],
    agentPromptEn: `Recipe [modern-b2b-solution]: Modern minimalist Bento architecture (Linear/Vercel poise) — 1px hairline borders, asymmetric Bento capability matrix, crisp product/service grid, FAQ, and restrained closing CTA.`,
  },
  {
    id: 'layout-custom',
    name: '自定义版式',
    subtitle: '不锁骨架 · 由 Agent 按站点类型与内容自行设计信息架构',
    badge: 'Agent 发挥',
    industries: [],
    siteTypes: ['b2b', 'landing', 'blog', 'news', 'affiliate', 'qa', 'forum', 'custom'],
    previewTheme: { bg: '#f4f4f5', surface: '#ffffff', primary: '#a1a1aa', accent: '#d4d4d8', heroStyle: 'clean-center' },
    layoutHighlights: [
      '不预设栏目骨架与行业组件套路',
      '有 site-build-blueprint 时跟 Composition；无 blueprint 时才查阅 modern-layout / ui-ux clarifier',
    ],
    agentPromptEn: `Recipe [layout-custom]: No fixed layout recipe. Prefer site-build-blueprint Composition when present; only consult modern-layout-archetypes / ui-ux-design-system as clarifiers if Floor fails or no blueprint. Keep Content vs Skin; do not invent CMS fields outside the contract.`,
    defaultStylePackId: 'custom',
  },
];

/** 版式 → 默认气质（皮肤）；layout-custom / 显式 custom 表示气质也开放 */
const DEFAULT_STYLE_BY_RECIPE = {
  'precision-industrial': 'swiss-precision',
  'hardware-architectural': 'swiss-precision',
  'fashion-lookbook': 'atelier-cream',
  'home-living-showcase': 'marketplace-warm',
  'automotive-parts-pro': 'cinema-dark',
  'electronics-datasheet': 'eng-minimal',
  'lighting-luminary': 'cinema-dark',
  'clean-medtech': 'docs-mint',
  'green-energy-tech': 'docs-mint',
  'packaging-custom-craft': 'eng-minimal',
  'agri-food-natural': 'marketplace-warm',
  'editorial-authority': 'warm-paper',
  'modern-b2b-solution': 'eng-minimal',
  'layout-custom': 'custom',
};

for (const recipe of TEMPLATE_RECIPES) {
  if (!recipe.defaultStylePackId) {
    recipe.defaultStylePackId = DEFAULT_STYLE_BY_RECIPE[recipe.id] || 'eng-minimal';
  }
}

const LEGACY_TEMPLATE_ALIAS = {
  'global-oem-catalog': 'hardware-architectural',
};

export const CUSTOM_LAYOUT_TEMPLATE_ID = 'layout-custom';

/** 含「自定义版式」的完整版式列表（catalog / UI） */
export function listLayoutRecipesWithCustom() {
  return TEMPLATE_RECIPES.slice();
}

export function getTemplateRecipe(recipeId) {
  const normalizedId = LEGACY_TEMPLATE_ALIAS[recipeId] || recipeId;
  return TEMPLATE_RECIPES.find((t) => t.id === normalizedId) || null;
}
