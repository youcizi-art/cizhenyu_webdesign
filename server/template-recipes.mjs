/**
 * Manus 风格视觉参考模板卡片库（Design Recipes，共 13 套，与 B2B 13 个细分行业严格一一对应）。
 * 底层统一复用 astro-site-starter 内核，通过结构化版式配方约束 Agent 生成风格鲜明且无“AI 廉价味”的商业网站。
 */

export const TEMPLATE_RECIPES = [
  {
    id: 'precision-industrial',
    name: '精密重工旗舰',
    subtitle: '硬朗工业栅格 · 数据指标首屏 · 参数表优先',
    badge: '工业机械专属',
    industries: ['industrial-machinery'],
    previewTheme: { bg: '#0f172a', surface: '#1e293b', primary: '#1d4ed8', accent: '#f97316', heroStyle: 'dark-split' },
    layoutHighlights: [
      '深石板色非对称双栏首屏，右侧悬浮产能/精度指标卡与设备主视觉',
      '首屏下方紧跟 4 列工厂实力数据条，产品详情直出 <SpecTable /> 与询盘表单',
    ],
    agentDesignPrompt: `【视觉参考模板：精密重工旗舰 (precision-industrial)】
- 整体调性：精密工程感、稳重克制；正文采用浅灰/白底承载参数表，首屏 Hero 与底部转化横幅采用深石板色（slate-950）形成强对比。
- 首屏结构：左 7 右 5 双栏布局，左侧清晰 H1 + 工业价值主张 + 「获取技术报价 / 浏览产品中心」双按钮；右侧设备主图配 2-3 个悬浮公差/产能指标徽章。
- 产品与参数：突出 <SpecTable /> 斑马纹规格表、ISO/CE 资质标签与 PDF 选型手册下载，严禁花哨渐变。`,
  },
  {
    id: 'hardware-architectural',
    name: '五金建材工程画册',
    subtitle: '类目金刚区 · 材质标准标签 · 批量供货转化',
    badge: '五金建材专属',
    industries: ['hardware-building'],
    previewTheme: { bg: '#ffffff', surface: '#f1f5f9', primary: '#1e3a8a', accent: '#ea580c', heroStyle: 'catalog-grid' },
    layoutHighlights: [
      '首页直出高频五金/建材分类入口与热销型号 4 列画册网格，缩短采购路径',
      '内置材质等级（不锈钢/合金标号）、承重耐候测试与 OEM 工程供货流程',
    ],
    agentDesignPrompt: `【视觉参考模板：五金建材工程画册 (hardware-architectural)】
- 整体调性：扎实可靠、高信息密度的工业选品画册，藏青主色配工程橙点缀 CTA，让工程采购商 30 秒内定位型号并询盘。
- 首页编排：紧凑首屏 Banner → 热门品类直达金刚区 → 精选产品 3-4 列画册网格（含材质/标号/规格摘要）→ 工程落地案例 → 4 步批量供货/OEM 流程 → 快速询价区。
- 详情页：强化多角度实拍、MOQ/包装/交期表格与右侧吸顶询盘引导。`,
  },
  {
    id: 'fashion-lookbook',
    name: '时尚画报与柔性定制',
    subtitle: '高定画报留白 · 面料细节特写 · 低 MOQ 定制',
    badge: '服装纺织专属',
    industries: ['apparel-textile'],
    previewTheme: { bg: '#fafaf9', surface: '#ffffff', primary: '#18181b', accent: '#b45309', heroStyle: 'editorial-grid' },
    layoutHighlights: [
      '极简暖白画布与大画幅 Lookbook 视觉卡片，凸显面料肌理与版型工艺',
      '清晰呈现打样周期、低 MOQ 柔性起订阶梯、环保面料认证与品控流程',
    ],
    agentDesignPrompt: `【视觉参考模板：时尚画报与柔性定制 (fashion-lookbook)】
- 整体调性：高端时尚画报与供应链实力兼具，采用暖白石色（stone-50）与墨黑（zinc-900）主色，点缀焦糖金（amber-700），大留白呈现质感。
- 首页编排：大画幅视觉首屏 + 品牌工艺定位 → 季度/核心系列 Lookbook 网格 → OEM/ODM 柔性定制阶梯（打样天数/MOQ/工艺选项）→ 面料认证与验厂实力 → 免费寄样与询盘入口。`,
  },
  {
    id: 'home-living-showcase',
    name: '现代家居生活美学馆',
    subtitle: '温暖空间场景 · 系列画册网格 · 贴牌定制展示',
    badge: '家居园艺专属',
    industries: ['home-garden-gifts'],
    previewTheme: { bg: '#fcfcfb', surface: '#f4f4f0', primary: '#0f766e', accent: '#d97706', heroStyle: 'catalog-grid' },
    layoutHighlights: [
      '空间场景化首屏与柔和大圆角卡片，按使用场景（室内/庭院/礼赠）组织品类',
      '突出 Logo/彩盒包装定制选项、现货快发与季节性新品电子画册下载',
    ],
    agentDesignPrompt: `【视觉参考模板：现代家居生活美学馆 (home-living-showcase)】
- 整体调性：温暖现代生活美学，低饱和青绿（teal-700）配琥珀金（amber-600）与米白画布，既有陈列感又兼顾 B2B 批采效率。
- 首页编排：场景感首屏 Banner → 按空间/用途划分的系列卡片 → 热门单品 4 列展示网格 → 定制工艺（Logo/包装/颜色）说明条 → 季节性 Catalog 下载与快速询盘。`,
  },
  {
    id: 'automotive-parts-pro',
    name: '汽摩精密配件专业站',
    subtitle: '车型适配检索 · OE 编号清晰 · 性能耐久背书',
    badge: '汽摩配件专属',
    industries: ['auto-moto-parts'],
    previewTheme: { bg: '#0f172a', surface: '#1e293b', primary: '#0f172a', accent: '#dc2626', heroStyle: 'dark-split' },
    layoutHighlights: [
      '动感精密暗色首屏与醒目性能红点缀，突出 OE 编号、适配车型与质保标准',
      '产品页强调适配车型规格矩阵、耐磨耐温测试报告与海外仓储直发能力',
    ],
    agentDesignPrompt: `【视觉参考模板：汽摩精密配件专业站 (automotive-parts-pro)】
- 整体调性：硬朗动感的汽车工程美学，深石墨黑首屏配警示红（red-600）关键 CTA，内容区用高对比白底确保 OE 编号和参数一目了然。
- 首页编排：高性能双栏首屏 + 核心总成/车型适配入口 → 热门配件型号网格（清晰标注 OE 号/适配品牌）→ 严苛质检与耐久实验数据条 → 全球分销/仓储交付说明 → 询盘表单。`,
  },
  {
    id: 'electronics-datasheet',
    name: '电子器件与参数选型站',
    subtitle: 'SKU 快速检索 · 电气规格表 · Datasheet 下载',
    badge: '电子硬件专属',
    industries: ['electronics-hardware'],
    previewTheme: { bg: '#f8fafc', surface: '#ffffff', primary: '#0284c7', accent: '#06b6d4', heroStyle: 'bento-modern' },
    layoutHighlights: [
      '精密科技浅灰画布与 1px 细线边框，面向硬件工程师优化参数扫读效率',
      '首屏直达核心器件分类与免费样品申请，详情页标配电气参数表与 PDF 规格书',
    ],
    agentDesignPrompt: `【视觉参考模板：电子器件与参数选型站 (electronics-datasheet)】
- 整体调性：工程师友好的科技精密风格，天蓝主色（sky-600）配青色点缀，等宽字体呈现型号 SKU 与关键电气参数。
- 首页编排：简洁科技首屏（含型号选型引导与免费申样 CTA）→ 核心元器件/模组 Bento 分类矩阵 → 典型应用领域（工控/车载/消费电子）→ 精选型号规格卡片 → 技术文档/Datasheet 下载中心。`,
  },
  {
    id: 'lighting-luminary',
    name: '商业照明与电气光影站',
    subtitle: '明暗光影对比 · 光效防护指标 · 工程照明案例',
    badge: '照明电气专属',
    industries: ['lighting-electrical'],
    previewTheme: { bg: '#0b1120', surface: '#172033', primary: '#1d4ed8', accent: '#eab308', heroStyle: 'dark-split' },
    layoutHighlights: [
      '深邃夜空首屏与暖金光束点缀，直观传递照明光学质感与电气工程实力',
      '内置流明/显指/IP-IK 防护参数表、IES 配光文件下载与商业市政落地案例',
    ],
    agentDesignPrompt: `【视觉参考模板：商业照明与电气光影站 (lighting-luminary)】
- 整体调性：极具空间光影层次的现代工程美学，深蓝夜空首屏配暖金黄（yellow-500）光效强调，正文区回归干净浅色突出光学与电气参数。
- 首页编排：光影场景首屏 + 核心指标（光效/寿命/防护等级）→ 照明/电气系列产品网格 → 商业/工业/市政工程案例集 → IES/选型目录下载 → 工程配光方案咨询表单。`,
  },
  {
    id: 'clean-medtech',
    name: '洁净医疗与生命科学',
    subtitle: '高留白临床质感 · 合规资质背书 · 严谨文献排版',
    badge: '医疗健康专属',
    industries: ['medical-lifescience'],
    previewTheme: { bg: '#f8fafc', surface: '#ffffff', primary: '#0369a1', accent: '#10b981', heroStyle: 'clean-center' },
    layoutHighlights: [
      '柔和极简浅冰蓝画布，大呼吸留白与克制阴影传递临床级高信任度',
      '核心页面首屏嵌入 <GeoAnswer /> 客观技术摘要，侧重临床应用与资料下载',
    ],
    agentDesignPrompt: `【视觉参考模板：洁净医疗与生命科学 (clean-medtech)】
- 整体调性：极简洁净、高信任度、低饱和冷色调（#f8fafc 画布 + sky-700 主色 + emerald-500 点缀），圆角统一 rounded-2xl。
- 首屏结构：居中或左文右图洁净版式，顶部附带简洁行业定位 Pill 标签，严禁编造任何虚假注册证号。
- 内容排版：强调临床/实验室应用场景、质量管理体系、严谨技术问答（FAQ + GeoAnswer）与长文出版级排版。`,
  },
  {
    id: 'green-energy-tech',
    name: '新能源与可持续材料',
    subtitle: '全幅生态首屏 · 能效指标面板 · 全球能源案例',
    badge: '化工能源专属',
    industries: ['chemical-energy'],
    previewTheme: { bg: '#f8faf9', surface: '#ffffff', primary: '#059669', accent: '#0ea5e9', heroStyle: 'eco-banner' },
    layoutHighlights: [
      '通透宽幅首屏搭配深祖母绿与石板文字，传递可持续材料与清洁能源实力',
      '突出能效/减碳指标卡、下游应用矩阵、MSDS/TDS 文档下载与标杆项目案例',
    ],
    agentDesignPrompt: `【视觉参考模板：新能源与可持续材料 (green-energy-tech)】
- 整体调性：自然科技感，以深祖母绿（emerald-600/700）与温和石板灰构建清爽视觉体系，避免刺眼荧光绿。
- 首页编排：宽幅场景首屏 + 关键能效/环保指标条 → 下游应用行业网格 → 核心材料/设备目录 → 全球落地项目案例 → MSDS/TDS 白皮书下载横幅。`,
  },
  {
    id: 'packaging-custom-craft',
    name: '定制包材与商用展示站',
    subtitle: '工艺材质矩阵 · 刀版定制流程 · 环保可降解标签',
    badge: '包装印刷专属',
    industries: ['packaging-printing'],
    previewTheme: { bg: '#ffffff', surface: '#f8fafc', primary: '#2563eb', accent: '#10b981', heroStyle: 'catalog-grid' },
    layoutHighlights: [
      '清爽工艺画册风格，按盒型/材质/印后工艺分类展示并支持快速打样入口',
      '内置 4 步刀版设计与打样流程、环保认证徽章与起订量阶梯说明',
    ],
    agentDesignPrompt: `【视觉参考模板：定制包材与商用展示站 (packaging-custom-craft)】
- 整体调性：明快精致的现代包装定制美学，清爽白底配钴蓝（blue-600）与环保绿（emerald-500）徽章，突出质感与定制灵活度。
- 首页编排：定制方案首屏（突出快速打样与环保材质）→ 盒型/包材分类卡片 → 热门定制案例与工艺细节网格 → 4 步定制流程（选型→刀版→打样→量产）→ 阶梯报价咨询表单。`,
  },
  {
    id: 'agri-food-natural',
    name: '自然食农与宠物溯源馆',
    subtitle: '自然有机色调 · 原料溯源链路 · 质检贴牌合作',
    badge: '食农宠物专属',
    industries: ['food-agri-pet'],
    previewTheme: { bg: '#fafaf7', surface: '#ffffff', primary: '#15803d', accent: '#f59e0b', heroStyle: 'eco-banner' },
    layoutHighlights: [
      '自然有机暖白画布与森林绿主色，传达安全、洁净与可信赖的供应链形象',
      '重点呈现产地溯源链路、农残/微生物质检标准、包装规格与海外贴牌合作',
    ],
    agentDesignPrompt: `【视觉参考模板：自然食农与宠物溯源馆 (agri-food-natural)】
- 整体调性：自然安全、温和可信赖，采用森林绿（green-700）配暖麦黄（amber-500）与自然米白底色。
- 首页编排：源头产地/自然感首屏 → 核心产品线分类（原料/成品/贴牌）→ 从源头到交付 4 步溯源质检流程 → 规格包装与海外渠道合作说明 → 免费索样与询盘入口。`,
  },
  {
    id: 'editorial-authority',
    name: '行业智库与高端企业服务',
    subtitle: '瑞士编辑网格 · ROI 量化案例 · 强 GEO 问答结构',
    badge: '企服物流专属',
    industries: ['b2b-saas-services'],
    previewTheme: { bg: '#ffffff', surface: '#f8fafc', primary: '#4f46e5', accent: '#0ea5e9', heroStyle: 'editorial-grid' },
    layoutHighlights: [
      '强排版层级与瑞士细线网格，突出服务权威度、物流/软件流程与客户 ROI 成果',
      '每个核心栏目顶部配高信息密度 <GeoAnswer /> 结论卡片，最大化 AI 搜索引用率',
    ],
    agentDesignPrompt: `【视觉参考模板：行业智库与高端企业服务 (editorial-authority)】
- 整体调性：极简高端咨询与现代 SaaS 编辑风格，深墨黑标题配靛蓝（indigo-600）精准强调，阅读舒适度极高。
- 首页编排：大字号观点型首屏 + 预约顾问 CTA → 核心服务/解决方案对比区 → 标杆客户案例（挑战/方案/量化 ROI）→ 行业深度洞察与白皮书 → 顾问预约与快速咨询表单。`,
  },
  {
    id: 'modern-b2b-solution',
    name: '现代通用 Bento 自由架构',
    subtitle: 'Bento 便当盒矩阵 · 通用全能布局 · 适配自定义赛道',
    badge: '自定义行业专属',
    industries: ['custom'],
    previewTheme: { bg: '#fafafa', surface: '#ffffff', primary: '#2563eb', accent: '#0ea5e9', heroStyle: 'bento-modern' },
    layoutHighlights: [
      '参考 Linear / Vercel 现代美学：1px 极细边框与 Bento Grid 模块化能力矩阵',
      '高度灵活适配任意自定义 B2B 赛道及多类型扩展站点，轻松承载全量业务模块',
    ],
    agentDesignPrompt: `【视觉参考模板：现代通用 Bento 自由架构 (modern-b2b-solution)】
- 整体调性：现代极简商业美学（参考 Linear / shadcn 风格），中性 zinc/slate 灰阶配单一主强调色，克制高级，适配各类自定义业务形态。
- 首页编排：居中大标题 Hero（配克制微光与核心视觉框）→ Bento Grid 不等宽核心能力矩阵 → 精选产品/服务网格 → 行业方案与客户背书 → 简洁 FAQ 与页脚转化 CTA。`,
  },
];

const LEGACY_TEMPLATE_ALIAS = {
  'global-oem-catalog': 'hardware-architectural',
};

export function getTemplateRecipe(recipeId) {
  const normalizedId = LEGACY_TEMPLATE_ALIAS[recipeId] || recipeId;
  return TEMPLATE_RECIPES.find((t) => t.id === normalizedId) || null;
}
