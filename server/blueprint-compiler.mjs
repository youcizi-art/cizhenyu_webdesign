/**
 * 确定性站点蓝图编译器：
 * 1. 持久化 site.blueprint.json（供 UI 回显用户配置）；
 * 2. 按用户勾选的 B2B 模块确定性生成 100% 合规的 collections.contract.ts 与 site.config.json；
 * 3. 动态写入站点专属构建 Skill（.agents/skills/site-build-blueprint/SKILL.md）；
 * 4. 编译首次建站 Prompt 与多轮增量改站 Prompt。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  B2B_MODULES,
  getIndustryPreset,
  normalizeSelectedModules,
} from './b2b-catalog.mjs';
import { getTemplateRecipe } from './template-recipes.mjs';

const SKILL_SYNC_DIRS = [
  join('.agents', 'skills', 'site-build-blueprint'),
  join('.opencode', 'skill', 'site-build-blueprint'),
  join('.cursor', 'skills', 'site-build-blueprint'),
  join('.claude', 'skills', 'site-build-blueprint'),
];

const SEO_GEO_FIELDS = [
  { name: 'seo_title', label: 'SEO 标题', type: 'text', ui: { group: '_seo' } },
  { name: 'seo_description', label: 'SEO 描述', type: 'textarea', ui: { group: '_seo' } },
  { name: 'canonical_url', label: '规范 URL', type: 'text', ui: { group: '_seo' } },
  {
    name: 'robots_directive',
    label: 'Robots 指令',
    type: 'select',
    options: ['index,follow', 'noindex,follow', 'noindex,nofollow'],
    defaultValue: 'index,follow',
    ui: { group: '_seo' },
  },
  { name: 'og_image', label: '社交分享图', type: 'image', ui: { group: '_seo' } },
  {
    name: 'schema_type',
    label: 'Schema 类型',
    type: 'select',
    options: ['None', 'Article', 'Product', 'FAQPage', 'LocalBusiness', 'WebPage', 'Organization'],
    defaultValue: 'None',
    ui: { group: '_schema' },
  },
  { name: 'schema_mapping', label: 'Schema 字段映射', type: 'json', ui: { group: '_schema' } },
  { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
];

function withSeoGeo(schemaDefault = 'None') {
  return SEO_GEO_FIELDS.map((f) =>
    f.name === 'schema_type' ? { ...f, defaultValue: schemaDefault } : f,
  );
}

/** 对齐 cizhenyu_payload resources/schema/b2b/b2b-models.json 的标准字段集 */
const MODULE_FIELDS_MAP = {
  company_info: [
    { name: 'company_name', label: '公司名称', type: 'text', required: true, isListDisplay: true },
    { name: 'organization_type', label: '组织类型', type: 'text' },
    {
      name: 'company_type',
      label: '公司类型',
      type: 'select',
      options: ['manufacturer', 'supplier', 'service_provider', 'software_company', 'education', 'organization', 'other'],
      isListDisplay: true,
    },
    { name: 'logo', label: 'Logo', type: 'image' },
    { name: 'footer_logo', label: '底部 Logo', type: 'image' },
    { name: 'slogan', label: 'Slogan / 标语', type: 'text' },
    { name: 'summary', label: '摘要', type: 'textarea' },
    { name: 'website', label: '官网地址', type: 'text' },
    { name: 'address', label: '公司地址', type: 'textarea' },
    { name: 'country', label: '国家/地区', type: 'text' },
    { name: 'phone', label: '联系电话', type: 'text' },
    { name: 'email', label: '联系邮箱', type: 'text' },
    { name: 'founding_date', label: '成立时间', type: 'text' },
    { name: 'social_profiles', label: '社交媒体 / sameAs', type: 'json', defaultValue: [] },
    { name: 'employee_count', label: '员工人数', type: 'number' },
    { name: 'factory_area', label: '工厂面积', type: 'text' },
    { name: 'main_services', label: '主营服务', type: 'textarea' },
    { name: 'about_content', label: '公司简介(富文本)', type: 'richtext' },
    ...withSeoGeo('Organization'),
  ],
  product: [
    { name: 'title', label: '产品标题', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'sku', label: 'SKU / 型号', type: 'text', isListDisplay: true },
    { name: 'brand', label: '品牌', type: 'text', isListDisplay: true },
    { name: 'spec_data', label: '产品规格参数', type: 'json' },
    { name: 'images', label: '产品图片 (多图)', type: 'multi_image' },
    { name: 'price', label: '参考价格', type: 'number' },
    { name: 'price_currency', label: '价格币种', type: 'text', defaultValue: 'USD' },
    { name: 'availability', label: '可售状态', type: 'select', options: ['InStock', 'OutOfStock', 'PreOrder'], defaultValue: 'InStock' },
    { name: 'summary', label: '摘要', type: 'textarea' },
    { name: 'tagline', label: '一句话定位', type: 'text' },
    { name: 'description', label: '详细描述', type: 'richtext' },
    { name: 'advantages', label: '核心优势', type: 'json', defaultValue: [] },
    { name: 'video_url', label: '产品视频 URL', type: 'text' },
    { name: 'oem_content', label: 'OEM / ODM', type: 'richtext' },
    { name: 'quality_content', label: '质量控制', type: 'richtext' },
    { name: 'application_scenes', label: '应用场景', type: 'richtext' },
    { name: 'certifications', label: '认证列表', type: 'json', defaultValue: [] },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    { name: 'url_slug', label: '访问路径', type: 'text' },
    ...withSeoGeo('Product'),
  ],
  product_category: [
    { name: 'name', label: '分类名称', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'description', label: '分类简介', type: 'textarea' },
    { name: 'cover', label: '分类封面', type: 'image' },
    { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0, isListDisplay: true },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    ...withSeoGeo('WebPage'),
  ],
  product_spec_template: [
    { name: 'name', label: '模板名称', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: '模板标识', type: 'text', isListDisplay: true },
    { name: 'spec_schema', label: '规格项定义', type: 'json', defaultValue: [] },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
  ],
  article: [
    { name: 'title', label: '标题', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'author', label: '作者', type: 'text', isListDisplay: true },
    {
      name: 'content_type',
      label: '内容类型',
      type: 'select',
      options: [
        { label: '新闻/资讯', value: 'news' },
        { label: '购买指南', value: 'buying_guide' },
        { label: '对比评测', value: 'comparison' },
        { label: '技术指南', value: 'technical' },
        { label: '应用指南', value: 'application_guide' },
      ],
      defaultValue: 'news',
      isListDisplay: true,
    },
    { name: 'cover', label: '封面', type: 'image' },
    { name: 'content', label: '正文', type: 'richtext' },
    { name: 'summary', label: '摘要', type: 'textarea' },
    { name: 'excerpt', label: '文章导读', type: 'textarea' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    { name: 'url_slug', label: '访问路径', type: 'text' },
    ...withSeoGeo('Article'),
  ],
  case_study: [
    { name: 'title', label: '案例标题', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'industry', label: '所属行业', type: 'text', isListDisplay: true },
    { name: 'client_name', label: '客户名称', type: 'text', isListDisplay: true },
    { name: 'cover', label: '案例封面', type: 'image' },
    { name: 'summary', label: '案例摘要', type: 'textarea' },
    { name: 'challenge', label: '项目挑战', type: 'richtext' },
    { name: 'solution', label: '解决方案', type: 'richtext' },
    { name: 'results', label: '项目成果', type: 'richtext' },
    { name: 'content', label: '案例正文', type: 'richtext' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    { name: 'url_slug', label: '访问路径', type: 'text' },
    ...withSeoGeo('Article'),
  ],
  industry: [
    { name: 'name', label: '行业名称', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'cover', label: '行业封面', type: 'image' },
    { name: 'summary', label: '行业摘要', type: 'textarea' },
    { name: 'pain_points', label: '行业痛点', type: 'richtext' },
    { name: 'solution_overview', label: '解决方案概述', type: 'richtext' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    { name: 'url_slug', label: '访问路径', type: 'text' },
    ...withSeoGeo('WebPage'),
  ],
  resource: [
    { name: 'title', label: '资料标题', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'resource_type', label: '资料类型', type: 'select', options: ['catalog', 'whitepaper', 'manual', 'datasheet', 'certificate'], defaultValue: 'catalog', isListDisplay: true },
    { name: 'cover', label: '封面图', type: 'image' },
    { name: 'file', label: '下载文件', type: 'file' },
    { name: 'summary', label: '资料摘要', type: 'textarea' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    ...withSeoGeo('WebPage'),
  ],
  faq: [
    { name: 'question', label: '问题', type: 'text', required: true, isListDisplay: true },
    { name: 'answer', label: '回答', type: 'richtext', required: true },
    { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0, isListDisplay: true },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    ...withSeoGeo('FAQPage'),
  ],
  content_block: [
    { name: 'block_key', label: '区块标识', type: 'text', required: true, isListDisplay: true },
    { name: 'title', label: '标题', type: 'text', isListDisplay: true },
    { name: 'subtitle', label: '副标题', type: 'textarea' },
    { name: 'image', label: '配图', type: 'image' },
    { name: 'cta_label', label: '按钮文案', type: 'text' },
    { name: 'cta_url', label: '按钮链接', type: 'text' },
    { name: 'extra_json', label: '扩展数据', type: 'json' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
  ],
  content_category: [
    { name: 'name', label: '分类名称', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
  ],
  page: [
    { name: 'title', label: '页面标题', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'summary', label: '页面摘要', type: 'textarea' },
    { name: 'content', label: '页面正文', type: 'richtext' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published', isListDisplay: true },
    ...withSeoGeo('WebPage'),
  ],
  nav_menu: [
    { name: 'name', label: '菜单名称', type: 'text', required: true, isListDisplay: true },
    { name: 'location', label: '展示区域', type: 'select', options: ['header', 'footer', 'sidebar'], defaultValue: 'header', isListDisplay: true },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
  ],
  nav_menu_item: [
    { name: 'label', label: '菜单文案', type: 'text', required: true, isListDisplay: true },
    { name: 'href', label: '链接地址', type: 'text', required: true, isListDisplay: true },
    { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0, isListDisplay: true },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
  ],
  inquiry: [
    { name: 'subject', label: '需求主题', type: 'text', isListDisplay: true },
    { name: 'name', label: '联系人姓名', type: 'text', required: true, isListDisplay: true },
    { name: 'email', label: '电子邮箱', type: 'text', required: true, isListDisplay: true },
    { name: 'phone', label: '联系电话', type: 'text' },
    { name: 'country', label: '国家/地区', type: 'text', isListDisplay: true },
    { name: 'content', label: '具体需求', type: 'textarea', required: true },
    { name: 'source', label: '流量来源', type: 'text' },
  ],
  online_message: [
    { name: 'name', label: '姓名', type: 'text', required: true, isListDisplay: true },
    { name: 'email', label: '邮箱', type: 'text', required: true, isListDisplay: true },
    { name: 'phone', label: '电话', type: 'text' },
    { name: 'message', label: '留言内容', type: 'textarea', required: true },
    { name: 'source', label: '来源页面', type: 'text' },
  ],
  entity: [
    { name: 'entity_name', label: '实体名称', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'summary', label: '定义摘要', type: 'textarea' },
    { name: 'content', label: '详细说明', type: 'richtext' },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ...withSeoGeo('WebPage'),
  ],
  taxonomy: [
    { name: 'name', label: '标签名称', type: 'text', required: true, isListDisplay: true },
    { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
    { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
  ],
  translation_fields: [
    { name: 'fields_json', label: '翻译字段配置', type: 'json', defaultValue: {} },
  ],
};

function readJsonSafe(file, fallback = null) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonPretty(file, value) {
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

export function defaultBlueprintForSite(siteKey, siteCfg = {}) {
  const preset = getIndustryPreset('industrial-machinery');
  return {
    version: 1,
    siteKey,
    topic: '',
    industryId: preset.id,
    displayName: siteCfg.displayName || siteKey,
    slogan: siteCfg.brand?.tagline || '',
    contactEmail: '',
    logoPath: '',
    primaryColor: siteCfg.brand?.primaryColor || preset.primaryColor,
    accentColor: siteCfg.brand?.accentColor || preset.accentColor,
    surfaceMode: siteCfg.brand?.surfaceMode || 'light',
    daisyTheme: siteCfg.theme || preset.defaultTheme,
    locales: Array.isArray(siteCfg.locales) && siteCfg.locales.length ? siteCfg.locales : ['en-US', 'zh-CN'],
    defaultLocale: siteCfg.defaultLocale || 'en-US',
    selectedModules: normalizeSelectedModules(preset.defaultModules),
    enableCrmWidget: false,
    templateId: preset.recommendedTemplate,
    hasBuiltOnce: false,
    updatedAt: new Date().toISOString(),
  };
}

export function readSiteBlueprint(siteDir, siteKey) {
  const siteCfg = readJsonSafe(join(siteDir, 'src', 'data', 'site.config.json'), {});
  const bpFile = join(siteDir, 'src', 'data', 'site.blueprint.json');
  const existing = readJsonSafe(bpFile, null);
  const fallback = defaultBlueprintForSite(siteKey, siteCfg);
  if (!existing) {
    // 兼容存量站点：若已经存在自定义过的内容或页面，标记 hasBuiltOnce=false 但保留 site.config 读取
    return fallback;
  }
  return {
    ...fallback,
    ...existing,
    siteKey,
    selectedModules: normalizeSelectedModules(existing.selectedModules || fallback.selectedModules),
  };
}

export function saveSiteBlueprint(siteDir, siteKey, patch) {
  const current = readSiteBlueprint(siteDir, siteKey);
  const next = {
    ...current,
    ...patch,
    siteKey,
    selectedModules: normalizeSelectedModules(patch.selectedModules || current.selectedModules),
    locales:
      Array.isArray(patch.locales) && patch.locales.length > 0 ? patch.locales : current.locales,
    updatedAt: new Date().toISOString(),
  };
  if (!next.locales.includes(next.defaultLocale)) {
    next.defaultLocale = next.locales[0] || 'en-US';
  }
  writeJsonPretty(join(siteDir, 'src', 'data', 'site.blueprint.json'), next);
  return next;
}

/**
 * 确定性装配：写入 collections.contract.ts、site.config.json、seed.manifest.json 与站点专属构建 Skill。
 */
export function materializeBlueprintIntoSite(siteDir, siteKey, blueprint) {
  const bp = saveSiteBlueprint(siteDir, siteKey, blueprint);
  const ns = siteKey.replace(/-/g, '_');
  const selectedSet = new Set(bp.selectedModules);
  const activeModules = B2B_MODULES.filter((m) => selectedSet.has(m.id));

  // 1. 生成确定性合规的 collections.contract.ts
  const contractList = activeModules.map((m) => ({
    logical: m.logical,
    name: m.name,
    modelSlug: m.modelSlug,
    reuseGlobalModel: true,
    groupSubPath: m.groupSubPath,
    presentationMode: m.presentationMode,
    apiMode: m.apiMode,
    fields: MODULE_FIELDS_MAP[m.id] || [],
  }));

  const contractTs = `/**
 * 站点数据集合与字段契约（由 WebDesign Studio 蓝图编译器按 B2B 全局标准真源确定性生成）。
 * 命名空间：${ns}_* · 已启用集合数：${contractList.length}
 */

export interface CmsFieldSpec {
  name: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'number'
    | 'select'
    | 'multi_select'
    | 'boolean'
    | 'date'
    | 'image'
    | 'multi_image'
    | 'file'
    | 'richtext'
    | 'json'
    | 'relation'
    | 'relation_single'
    | 'relation_multi'
    | 'reference';
  required?: boolean;
  options?: Array<string | { label: string; value: string }>;
  defaultValue?: unknown;
  isListDisplay?: boolean;
  ui?: { group?: '_seo' | '_schema' | '_geo' };
}

export interface CmsCollectionContract {
  logical: string;
  name: string;
  modelSlug: string;
  reuseGlobalModel: boolean;
  groupSubPath: string;
  presentationMode: 'list' | 'single_form';
  apiMode: 'public_read' | 'submit_only';
  fields: CmsFieldSpec[];
}

export const SITE_COLLECTIONS_CONTRACT: CmsCollectionContract[] = ${JSON.stringify(contractList, null, 2)};
`;
  const contractPath = join(siteDir, 'src', 'data', 'contracts', 'collections.contract.ts');
  mkdirSync(resolve(contractPath, '..'), { recursive: true });
  writeFileSync(contractPath, contractTs, 'utf8');

  // 2. 更新 site.config.json（品牌色、主题、语种、导航栏）
  const siteCfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  const existingCfg = readJsonSafe(siteCfgPath, {});
  const navItems = [{ key: 'home', href: '/', labels: { 'en-US': 'Home', 'zh-CN': '首页' } }];
  for (const mod of activeModules) {
    if (mod.navItem && !navItems.some((n) => n.key === mod.navItem.key)) {
      navItems.push(mod.navItem);
    }
  }
  writeJsonPretty(siteCfgPath, {
    ...existingCfg,
    siteKey: ns,
    displayName: bp.displayName || existingCfg.displayName || siteKey,
    theme: bp.daisyTheme || existingCfg.theme || 'corporate',
    defaultLocale: bp.defaultLocale,
    locales: bp.locales,
    brand: {
      ...(existingCfg.brand || {}),
      primaryColor: bp.primaryColor,
      accentColor: bp.accentColor,
      surfaceMode: bp.surfaceMode,
      tagline: bp.slogan || existingCfg.brand?.tagline || '',
      logo: bp.logoPath || existingCfg.brand?.logo || '',
    },
    navigation: navItems,
  });

  // 3. 同步 seed/seed.manifest.json 语种
  const manifestPath = join(siteDir, 'seed', 'seed.manifest.json');
  const existingManifest = readJsonSafe(manifestPath, null);
  if (existingManifest) {
    writeJsonPretty(manifestPath, {
      ...existingManifest,
      locales: bp.locales,
    });
  }

  // 4. 动态生成站点专属构建 Skill（同步至各 Agent Skill 目录）
  const industry = getIndustryPreset(bp.industryId);
  const template = getTemplateRecipe(bp.templateId);
  const moduleLines = activeModules
    .map(
      (m) =>
        `- **${m.name}**（逻辑集合 \`${ns}_${m.logical}\` / 模型 \`${m.modelSlug}\`）：${m.shortDesc}；前端位置：\`${m.routeHint}\``,
    )
    .join('\n');

  const skillMd = `---
name: site-build-blueprint
description: 当前站点「${bp.displayName || siteKey}」的专属 B2B 建站蓝图、行业模块清单与视觉参考模板约束。在构建或修改本站点前必须先阅读并严格执行。
---

# ${bp.displayName || siteKey} — 站点专属构建蓝图

## 1. 站点定位与品牌基础信息
- **站点标识 / 命名空间**：\`${siteKey}\`（CMS 前缀 \`${ns}_*\`）
- **核心建站主题**：${bp.topic || '（以用户本次对话输入为准）'}
- **所属行业**：${industry.name}（${industry.tagline}）
- **行业文案基调**：${industry.toneGuide}
- **品牌色板**：主色 \`${bp.primaryColor}\` · 辅色 \`${bp.accentColor}\` · 表面模式 \`${bp.surfaceMode}\` · DaisyUI 基础主题 \`${bp.daisyTheme}\`
- **品牌 Logo**：${bp.logoPath ? `已上传至 \`${bp.logoPath}\`（请在页眉、页脚与 \`seed/company_info.json\` 中引用）` : '未上传，请使用简洁专业的纯文字 + \`@lucide/astro\` 图标品牌标识'}
- **目标语种**：\`${bp.locales.join(', ')}\`（默认语种：\`${bp.defaultLocale}\`）
- **品牌标语**：${bp.slogan || '请围绕站点主题生成专业、克制、有说服力的 B2B Slogan'}
- **联系邮箱**：${bp.contactEmail || '（如未提供，请使用符合品牌域名的占位演示邮箱如 sales@example.com）'}
- **CRM 在线客服挂件**：${bp.enableCrmWidget ? '用户已勾选启用：可在对接阶段通过 \`deploy_get_context\` 读取 CRM 地址并注入 \`customHeadScript\`' : '暂不强制挂载'}

## 2. 已勾选启用的 B2B 栏目与功能模块（共 ${activeModules.length} 项）
以下集合契约已确定性写入 \`src/data/contracts/collections.contract.ts\`，**严禁私自改名或违背三层字段铁律**：
${moduleLines}

## 3. 视觉参考模板约束
${template ? template.agentDesignPrompt : '采用现代克制的 B2B 商务风格，参考 astro-frontend-design 规范执行。'}

## 4. 静态期构建验收清单
1. 在 \`src/styles/global.css\` 中通过 DaisyUI v5 \`@plugin "daisyui/theme"\` 精确注入主色 \`${bp.primaryColor}\` 与辅色 \`${bp.accentColor}\`。
2. 为所有勾选的展示型模块在 \`seed/*.json\` 中填充高质量多语种（\`${bp.locales.join(', ')}\`）行业演示数据（切忌留存无关 demo 文案，严禁捏造虚假证书编号），并确保 \`src/data/loaders/site-loader.ts\` 统一读数。
3. 为已勾选的模块完整实现对应的 \`src/pages/[locale]/...\` 列表页与详情页，保持导航栏、页脚链接 100% 可访问无 404。
4. 完成后运行 \`npx astro check\` 与 \`webdesign_audit_seo_geo\`（传入 \`siteKey: "${siteKey}"\`），确保零类型错误且 SEO/GEO 合规项全绿。
`;

  for (const rel of SKILL_SYNC_DIRS) {
    const destDir = join(siteDir, rel);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(join(destDir, 'SKILL.md'), skillMd, 'utf8');
  }

  return { blueprint: bp, contractCount: contractList.length };
}

/**
 * 编译发送给无头 Agent 的任务 Prompt。
 */
export function compileAgentPrompt({
  siteKey,
  blueprint,
  userMessage,
  isInitialBuild,
  activePreviewPath = '',
  attachments = [],
}) {
  const attachNote =
    attachments.length > 0
      ? `\n\n【用户随本次指令上传的参考文件】\n${attachments.map((a) => `- \`${a.relPath}\`（${a.name}）`).join('\n')}\n请读取上述文件作为构建参考。`
      : '';

  const headlessRule = `\n\n【无头工作台执行规范】当前正由 WebDesign 工作台实时驱动并直播给用户：
- 请勿调用任何等待人工交互的阻塞提问工具；遇到未指定的细节请按行业最佳实践自主决策并在最终回复中简明说明；
- 直接修改站点代码与 \`seed/*.json\`，保持 \`src/data/site.config.json\` 中 \`dataSource: "mock"\`（除非用户明确要求对接 CMS/部署）；
- 每次实质性修改完成后，运行 \`npx astro check\` 检查类型，并调用 \`webdesign_audit_seo_geo\`（\`siteKey: "${siteKey}"\`）自检。`;

  if (isInitialBuild) {
    const topicText = (blueprint.topic || userMessage || '').trim();
    const extraPrompt =
      userMessage && userMessage.trim() !== topicText
        ? `\n\n【用户补充要求】\n${userMessage.trim()}`
        : '';
    return `请为站点「${blueprint.displayName || siteKey}」（目录 \`${siteKey}\`）执行完整的 B2B 网站首版构建。

【核心建站主题】
${topicText}${extraPrompt}${attachNote}

【执行步骤】
1. 首先阅读本工作区已生成的三个核心 Skills：\`.agents/skills/site-build-blueprint/SKILL.md\`、\`.agents/skills/astro-frontend-design/SKILL.md\` 与 \`.agents/skills/seo-geo-optimization/SKILL.md\`。
2. 定制 \`src/styles/global.css\` 品牌色板（主色 \`${blueprint.primaryColor}\`、辅色 \`${blueprint.accentColor}\`），并依据选定参考模板改造 \`src/components/SiteHeader.astro\`、\`SiteFooter.astro\` 与首页 \`src/pages/[locale]/index.astro\`。
3. 为所有已启用栏目在 \`seed/\` 下生成专业、真实的 B2B 多语种（${blueprint.locales.join(', ')}）行业演示内容，并在 \`src/data/loaders/site-loader.ts\` 与 \`src/pages/[locale]/\` 中完整实现对应页面路由。
4. 运行 \`npx astro check\` 与 \`webdesign_audit_seo_geo\` 校验无误后，用简明中文向用户汇报已完成哪些页面与模块。${headlessRule}`;
  }

  const routeHint = activePreviewPath
    ? `\n（用户当前正在预览页面：\`${activePreviewPath}\`）`
    : '';
  return `请基于当前站点工程（\`${siteKey}\`）继续执行以下修改需求：${routeHint}

【用户修改指令】
${String(userMessage || '').trim()}${attachNote}

请遵循 \`.agents/skills/site-build-blueprint/SKILL.md\` 与 \`.agents/skills/astro-frontend-design/SKILL.md\`，精准修改相关页面、组件、样式或 \`seed/\` 数据，完成后验证无语法错误并简明汇报改动点。${headlessRule}`;
}
