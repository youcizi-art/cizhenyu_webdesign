/**
 * 8 大站点类型定义：每种站点类型对应 templates/ 下独立完整的 Astro 模板目录。
 * 现有 B2B 模板 (astro-site-starter) 保持不变，其余站点类型逐一独立演进、互不牵连。
 *
 * deployTarget（与 publishMode 配合，对齐 cizhenyu_astro）：
 * - pages — 纯静态上线（publishMode=static）：构建期烤 HTML，改则重建上传
 * - workers_static_assets — SSR + 边缘长缓存 + /api/revalidate
 *   · publishMode=cms：展示站与论坛/问答一律走此目标（CMS 改稿可即时失效缓存）
 *   · forum/qa：类型默认即 workers（会员/互动需要运行时）
 */

export const DEPLOY_TARGET_PAGES = 'pages';
export const DEPLOY_TARGET_WORKERS = 'workers_static_assets';

/**
 * 按站点类型 + 发布形态解析部署目标。
 * - publishMode=cms → 强制 workers（忽略 site.config 里残留的 pages，避免烤死 HTML 无法 revalidate）
 * - publishMode=static → 展示站 pages；forum/qa 仍 workers
 * - 无 publishMode → 显式 override 或类型 defaultDeployTarget
 *
 * @param {string} siteTypeId
 * @param {string} [override]
 * @param {string} [publishMode] static | cms | ''
 */
export function resolveDefaultDeployTarget(siteTypeId, override = '', publishMode = '') {
  const mode = String(publishMode || '')
    .trim()
    .toLowerCase();
  const raw = String(override || '').trim();
  const spec = SITE_TYPES.find((t) => t.id === siteTypeId);

  if (mode === 'cms') {
    return DEPLOY_TARGET_WORKERS;
  }

  if (mode === 'static') {
    if (spec?.defaultDeployTarget === DEPLOY_TARGET_WORKERS) {
      return DEPLOY_TARGET_WORKERS;
    }
    if (raw === DEPLOY_TARGET_PAGES || raw === DEPLOY_TARGET_WORKERS) return raw;
    return DEPLOY_TARGET_PAGES;
  }

  if (raw === DEPLOY_TARGET_PAGES || raw === DEPLOY_TARGET_WORKERS) return raw;
  return spec?.defaultDeployTarget || DEPLOY_TARGET_PAGES;
}

export const SITE_TYPES = [
  {
    id: 'b2b',
    name: 'B2B 品牌与外贸官网',
    badge: '独立模板已就绪',
    templateDir: 'astro-site-starter',
    description: '面向制造商、供应链与企业服务，内置 19 个标准 B2B 集合与行业预设，支持多语种、规格表与 CRM 询盘。',
    supportsIndustryPresets: true,
    supportsMembership: false,
    /** 无 publishMode 时的默认；cms 发布由 resolveDefaultDeployTarget 强制 workers */
    defaultDeployTarget: DEPLOY_TARGET_PAGES,
    recommendedTemplate: 'precision-industrial',
    defaultModules: [
      'company_info',
      'inquiry',
      'content_block',
      'nav_menu',
      'nav_menu_item',
      'product',
      'product_category',
      'product_spec_template',
      'case_study',
      'industry',
      'resource',
      'article',
      'faq',
    ],
  },
  {
    id: 'landing',
    name: '单页应用 / 转化落地页',
    badge: '独立模板已就绪',
    templateDir: 'astro-landing-starter',
    description: '单页锚点高转化叙事架构（根路径直出免重定向、价格周期切换、UTM 留资捕获），适合产品首发与活动投放。',
    supportsIndustryPresets: false,
    supportsMembership: false,
    defaultDeployTarget: DEPLOY_TARGET_PAGES,
    recommendedTemplate: 'saas-launch-landing',
    defaultModules: ['company_info', 'content_block', 'case_study', 'faq', 'inquiry'],
  },
  {
    id: 'blog',
    name: '独立博客 / 数字花园',
    badge: '独立模板已就绪',
    templateDir: 'astro-blog-starter',
    description: '出版级长文排版、代码高亮、悬浮目录 TOC、标签归档、深浅主题切换与 RSS 订阅，专注高可读性与 GEO 权威引用。',
    supportsIndustryPresets: false,
    supportsMembership: false,
    defaultDeployTarget: DEPLOY_TARGET_PAGES,
    recommendedTemplate: 'minimal-digital-garden',
    defaultModules: [
      'company_info',
      'nav_menu',
      'nav_menu_item',
      'article',
      'content_category',
      'taxonomy',
      'page',
      'subscriber',
      'online_message',
    ],
  },
  {
    id: 'affiliate',
    name: '联盟营销 / 评测导购',
    badge: '独立模板已就绪',
    templateDir: 'astro-affiliate-starter',
    description: '多维参数横向对比矩阵、Top 榜单、优缺点评测卡、FTC 合规免责声明与 /go/[slug] 联盟外链追踪跳板。',
    supportsIndustryPresets: false,
    supportsMembership: false,
    defaultDeployTarget: DEPLOY_TARGET_PAGES,
    recommendedTemplate: 'pro-review-matrix',
    defaultModules: [
      'company_info',
      'content_block',
      'nav_menu',
      'nav_menu_item',
      'offer',
      'roundup',
      'article',
      'content_category',
      'faq',
    ],
  },
  {
    id: 'news',
    name: '资讯门户 / 行业媒体',
    badge: '独立模板已就绪',
    templateDir: 'astro-news-starter',
    description: '头条焦点矩阵、7×24 快讯流、多频道分类、作者专栏、RSS 订阅与邮件简报，可选会员专属深度报道权限。',
    supportsIndustryPresets: false,
    supportsMembership: true,
    defaultDeployTarget: DEPLOY_TARGET_PAGES,
    recommendedTemplate: 'tech-newsroom-grid',
    defaultModules: [
      'company_info',
      'content_block',
      'nav_menu',
      'nav_menu_item',
      'article',
      'flash_news',
      'content_category',
      'page',
      'subscriber',
    ],
  },
  {
    id: 'qa',
    name: '知识库与问答社区',
    badge: '独立模板已就绪',
    templateDir: 'astro-knowledge-starter',
    description: '独立于轻论坛：融合三栏树状文档知识库（Docs/Wiki）与社区问答采纳，天然适配 TechArticle/QAPage 结构化数据抢占 AI 引用。',
    supportsIndustryPresets: false,
    supportsMembership: true,
    defaultDeployTarget: DEPLOY_TARGET_WORKERS,
    recommendedTemplate: 'modern-docs-kb',
    defaultModules: [
      'company_info',
      'nav_menu',
      'nav_menu_item',
      'doc_page',
      'question',
      'answer',
      'faq',
      'entity',
      'content_category',
      'member_auth',
    ],
  },
  {
    id: 'forum',
    name: '轻论坛 / 兴趣讨论社区',
    badge: '独立模板已就绪',
    templateDir: 'astro-forum-starter',
    description: '独立于知识库：基于 CMS 会员体系与细粒度权限，提供版块分类、主题发帖、盖楼回帖讨论与会员个人中心。',
    supportsIndustryPresets: false,
    supportsMembership: true,
    defaultDeployTarget: DEPLOY_TARGET_WORKERS,
    recommendedTemplate: 'clean-discussion-forum',
    defaultModules: [
      'company_info',
      'nav_menu',
      'nav_menu_item',
      'content_category',
      'thread',
      'reply',
      'member_auth',
      'page',
    ],
  },
  {
    id: 'custom',
    name: '自定义站点（自由架构）',
    badge: '独立模板已就绪',
    templateDir: 'astro-custom-starter',
    description: '剥离固定行业预设的纯净 Astro v7 底座，可自由组合任意 CMS 模型、会员权限及后续支付插件能力，由 Agent 自由规划。',
    supportsIndustryPresets: false,
    supportsMembership: true,
    defaultDeployTarget: DEPLOY_TARGET_PAGES,
    recommendedTemplate: 'modern-b2b-solution',
    defaultModules: [
      'company_info',
      'content_block',
      'nav_menu',
      'nav_menu_item',
      'article',
      'page',
      'inquiry',
    ],
  },
];
