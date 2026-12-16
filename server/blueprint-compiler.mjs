/**
 * 多类型站点蓝图编译器：
 * 1. 持久化 site.blueprint.json（支持 8 大站点类型、12+1 B2B 行业、多参考网站 URL、真实资料包、object 调研项目导入）；
 * 2. 确定性生成 100% 合规的 collections.contract.ts 与 site.config.json（含转化浮窗与埋点槽位）；
 * 3. 同步生成站点专属构建 Skill（.agents/skills/site-build-blueprint/SKILL.md）与可读可微调的首轮构建提示词，透明展示给用户确认。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  getIndustryPreset,
  getModulesForSiteType,
  getSiteTypeSpec,
  normalizeSelectedModules,
} from './site-catalog.mjs';
import { MODULE_FIELDS_MAP } from './module-fields.mjs';
import {
  findVisualRecipeById,
  readTemplateManifest,
  resolveTemplateForSiteType,
} from './template-registry.mjs';

const SKILL_SYNC_DIRS = [
  join('.dsh', 'skills', 'site-build-blueprint'),
  join('.agents', 'skills', 'site-build-blueprint'),
  join('.opencode', 'skills', 'site-build-blueprint'),
  join('.opencode', 'skill', 'site-build-blueprint'),
  join('.cursor', 'skills', 'site-build-blueprint'),
  join('.claude', 'skills', 'site-build-blueprint'),
];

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

export function defaultBlueprintForSite(siteKey, siteCfg = {}, positioning = {}) {
  const siteType = getSiteTypeSpec(positioning.siteType || 'b2b');
  const resolvedTpl = resolveTemplateForSiteType(siteType.id);
  const tplManifest = resolvedTpl.manifest || {};
  const tplDefaults = tplManifest.defaultConfig || {};
  const useIndustry = Boolean(siteType.supportsIndustryPresets);
  const industryId = useIndustry
    ? String(positioning.industryId || 'industrial-machinery').trim() || 'industrial-machinery'
    : '';
  const preset = useIndustry && industryId ? getIndustryPreset(industryId) : null;
  const modulesSource = preset?.defaultModules || tplDefaults.defaultModules || siteType.defaultModules;
  const defaultLocales =
    Array.isArray(siteCfg.locales) && siteCfg.locales.length
      ? siteCfg.locales
      : Array.isArray(tplDefaults.locales) && tplDefaults.locales.length
        ? tplDefaults.locales
        : ['en-US', 'zh-CN'];

  return {
    version: 2,
    siteKey,
    siteType: siteType.id,
    installedTemplateDir:
      positioning.installedTemplateDir ||
      siteCfg.installedTemplateDir ||
      resolvedTpl.templateDirName,
    topic: String(positioning.topic || '').trim(),
    industryId,
    customIndustryName:
      useIndustry && industryId === 'custom'
        ? String(positioning.customIndustryName || '').trim()
        : '',
    displayName: siteCfg.displayName || siteKey,
    slogan: siteCfg.brand?.tagline || '',
    contactEmail: '',
    whatsapp: '',
    logoPath: '',
    primaryColor: siteCfg.brand?.primaryColor || preset?.primaryColor || tplDefaults.primaryColor || '#0F4C81',
    accentColor: siteCfg.brand?.accentColor || preset?.accentColor || tplDefaults.accentColor || '#F59E0B',
    surfaceMode: siteCfg.brand?.surfaceMode || preset?.surfaceMode || tplDefaults.surfaceMode || 'light',
    daisyTheme: siteCfg.theme || preset?.defaultTheme || tplDefaults.daisyTheme || 'corporate',
    locales: defaultLocales,
    defaultLocale: siteCfg.defaultLocale || tplDefaults.defaultLocale || defaultLocales[0] || 'en-US',
    routingMode: siteCfg.routingMode || tplDefaults.routingMode || 'prefix_always',
    selectedModules: normalizeSelectedModules(modulesSource, siteType.id),
    enableCrmWidget: false,
    enableConversionDock:
      typeof tplDefaults.enableConversionDock === 'boolean'
        ? tplDefaults.enableConversionDock
        : siteType.id === 'b2b',
    enableNewsletter:
      typeof tplDefaults.enableNewsletter === 'boolean'
        ? tplDefaults.enableNewsletter
        : ['blog', 'news', 'affiliate'].includes(siteType.id),
    affiliateDisclosure:
      siteCfg.affiliate?.disclosure ||
      tplDefaults.affiliateDisclosure ||
      (siteType.id === 'affiliate'
        ? 'Disclosure: We independently test and review every product. When you buy through links on our site, we may earn an affiliate commission at no extra cost to you.'
        : ''),
    analytics: {
      ga4Id: '',
      gtmId: '',
      googleSiteVerification: '',
      bingSiteVerification: '',
    },
    referenceSites: [],
    realBusinessMaterials: '',
    linkedObjectProjectId: '',
    templateId: preset?.recommendedTemplate || tplDefaults.recommendedTemplate || siteType.recommendedTemplate,
    hasBuiltOnce: false,
    updatedAt: new Date().toISOString(),
  };
}

export function readSiteBlueprint(siteDir, siteKey) {
  const siteCfg = readJsonSafe(join(siteDir, 'src', 'data', 'site.config.json'), {});
  const existing = readJsonSafe(join(siteDir, 'src', 'data', 'site.blueprint.json'), null);
  const fallback = defaultBlueprintForSite(siteKey, siteCfg);
  if (!existing) return fallback;
  const siteType = existing.siteType || 'b2b';
  return {
    ...fallback,
    ...existing,
    siteKey,
    siteType,
    analytics: { ...fallback.analytics, ...(existing.analytics || {}) },
    referenceSites: Array.isArray(existing.referenceSites) ? existing.referenceSites : [],
    selectedModules: normalizeSelectedModules(existing.selectedModules || fallback.selectedModules, siteType),
  };
}

export function saveSiteBlueprint(siteDir, siteKey, patch) {
  const bpFile = join(siteDir, 'src', 'data', 'site.blueprint.json');
  const alreadyInitialized = existsSync(bpFile);
  const current = readSiteBlueprint(siteDir, siteKey);
  // 站点拉取独立模板后锁定 siteType 与 installedTemplateDir，其余配置允许随时修改
  const lockedSiteType = alreadyInitialized
    ? current.siteType || 'b2b'
    : patch.siteType || current.siteType || 'b2b';
  const lockedTemplateDir = alreadyInitialized
    ? current.installedTemplateDir
    : patch.installedTemplateDir || current.installedTemplateDir;
  const next = {
    ...current,
    ...patch,
    siteKey,
    siteType: lockedSiteType,
    installedTemplateDir: lockedTemplateDir,
    analytics: { ...current.analytics, ...(patch.analytics || {}) },
    referenceSites: Array.isArray(patch.referenceSites) ? patch.referenceSites : current.referenceSites,
    selectedModules: normalizeSelectedModules(
      patch.selectedModules || current.selectedModules,
      lockedSiteType,
    ),
    locales:
      Array.isArray(patch.locales) && patch.locales.length > 0 ? patch.locales : current.locales,
    updatedAt: new Date().toISOString(),
  };
  if (!next.locales.includes(next.defaultLocale)) {
    next.defaultLocale = next.locales[0] || 'en-US';
  }
  writeJsonPretty(bpFile, next);
  return next;
}

/**
 * 确定性装配：写入 collections.contract.ts、site.config.json、站点专属 SKILL.md，并同步编译返回首轮提示词供弹窗确认。
 */
export function materializeBlueprintIntoSite(
  siteDir,
  siteKey,
  blueprint,
  { objectContextSummary = '', crmOrigin = '' } = {},
) {
  const bp = saveSiteBlueprint(siteDir, siteKey, blueprint);
  const ns = siteKey.replace(/-/g, '_');
  const siteTypeSpec = getSiteTypeSpec(bp.siteType);
  const allowedModules = getModulesForSiteType(bp.siteType);
  const selectedSet = new Set(bp.selectedModules);
  const activeModules = allowedModules.filter((m) => selectedSet.has(m.id));

  // 1. 生成确定性合规 collections.contract.ts（跳过纯功能开关如 member_auth）
  const contractList = activeModules
    .filter((m) => !m.isFeatureOnly)
    .map((m) => ({
      logical: m.logical,
      name: m.name,
      modelSlug: m.reuseGlobalModel ? m.modelSlug : `${ns}_${m.modelSlug}`,
      reuseGlobalModel: Boolean(m.reuseGlobalModel),
      groupSubPath: m.groupSubPath,
      presentationMode: m.presentationMode,
      apiMode: m.apiMode,
      fields: MODULE_FIELDS_MAP[m.id] || [],
    }));

  const contractTs = `/**
 * 站点数据集合与字段契约（由 WebDesign Studio v2 蓝图编译器按站点类型「${siteTypeSpec.name}」确定性生成）。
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
  apiMode: 'public_read' | 'submit_only' | 'member_write' | 'member_read';
  fields: CmsFieldSpec[];
}

export const SITE_COLLECTIONS_CONTRACT: CmsCollectionContract[] = ${JSON.stringify(contractList, null, 2)};
`;
  const contractPath = join(siteDir, 'src', 'data', 'contracts', 'collections.contract.ts');
  mkdirSync(resolve(contractPath, '..'), { recursive: true });
  writeFileSync(contractPath, contractTs, 'utf8');

  // 2. 更新 site.config.json（品牌、语种、导航、已启用模块开关、埋点槽位、转化浮窗与站点类型专属配置）
  const siteCfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  const existingCfg = readJsonSafe(siteCfgPath, {});
  const tplManifest = readTemplateManifest(siteDir);
  const navItems =
    bp.siteType === 'landing' && Array.isArray(existingCfg.navigation) && existingCfg.navigation.length > 0
      ? existingCfg.navigation
      : [{ key: 'home', href: '/', labels: { 'en-US': 'Home', 'zh-CN': '首页' } }];
  if (bp.siteType !== 'landing') {
    for (const mod of activeModules) {
      if (mod.navItem && !navItems.some((n) => n.key === mod.navItem.key)) {
        navItems.push(mod.navItem);
      }
    }
  }
  writeJsonPretty(siteCfgPath, {
    ...existingCfg,
    siteKey: ns,
    siteType: bp.siteType,
    installedTemplateDir: bp.installedTemplateDir || existingCfg.installedTemplateDir || 'astro-site-starter',
    displayName: bp.displayName || existingCfg.displayName || siteKey,
    theme: bp.daisyTheme || existingCfg.theme || 'corporate',
    defaultLocale: bp.defaultLocale,
    locales: bp.locales,
    routingMode: bp.routingMode || existingCfg.routingMode || 'prefix_always',
    enabledModules: bp.selectedModules,
    brand: {
      ...(existingCfg.brand || {}),
      primaryColor: bp.primaryColor,
      accentColor: bp.accentColor,
      surfaceMode: bp.surfaceMode,
      tagline: bp.slogan || existingCfg.brand?.tagline || '',
      logo: bp.logoPath || existingCfg.brand?.logo || '',
    },
    analytics: bp.analytics,
    crmWidget: {
      enabled: Boolean(bp.enableCrmWidget),
      origin: String(crmOrigin || existingCfg.crmWidget?.origin || '').trim(),
    },
    conversionDock: {
      enabled: Boolean(bp.enableConversionDock),
      whatsapp: bp.whatsapp || '',
      email: bp.contactEmail || '',
    },
    newsletter: {
      enabled: Boolean(bp.enableNewsletter),
    },
    ...(bp.siteType === 'affiliate'
      ? {
          affiliate: {
            ...(existingCfg.affiliate || {}),
            disclosure: bp.affiliateDisclosure || existingCfg.affiliate?.disclosure || '',
          },
        }
      : {}),
    navigation: navItems,
  });

  // 3. 同步 seed/seed.manifest.json 语种与实际存在的 seedOrder
  const manifestPath = join(siteDir, 'seed', 'seed.manifest.json');
  const existingManifest = readJsonSafe(manifestPath, null);
  if (existingManifest) {
    const candidateSeeds = activeModules
      .filter((m) => !m.isFeatureOnly && m.apiMode !== 'submit_only')
      .map((m) => `${m.logical}.json`)
      .filter((f) => existsSync(join(siteDir, 'seed', f)));
    const nextSeedOrder =
      candidateSeeds.length > 0 ? candidateSeeds : existingManifest.seedOrder || ['company_info.json'];
    writeJsonPretty(manifestPath, {
      ...existingManifest,
      locales: bp.locales,
      seedOrder: nextSeedOrder,
    });
  }

  // 4. 动态生成站点专属 SKILL.md
  const industry = getIndustryPreset(bp.industryId);
  const industryLabel =
    bp.siteType === 'b2b'
      ? bp.industryId === 'custom' && bp.customIndustryName?.trim()
        ? `自定义行业：${bp.customIndustryName.trim()}`
        : `${industry.name}（${industry.tagline}）`
      : `按站点类型「${siteTypeSpec.name}」定位`;
  const template = findVisualRecipeById(bp.templateId);
  const hasMemberFeature = selectedSet.has('member_auth');

  const moduleLines = activeModules
    .map(
      (m) =>
        `- **${m.name}**（${m.isFeatureOnly ? '会员交互特性' : `集合 \`${ns}_${m.logical}\` · 模型 \`${m.reuseGlobalModel ? m.modelSlug : `${ns}_${m.modelSlug}`}\``}）：${m.shortDesc}；前端：\`${m.routeHint}\``,
    )
    .join('\n');

  const refSites = (bp.referenceSites || []).filter((r) => r && String(r.url || '').trim());
  const refLines =
    refSites.length > 0
      ? refSites
          .map(
            (r, i) =>
              `${i + 1}. \`${String(r.url).trim()}\`（参考重点：${(r.aspects || ['视觉配色与排版', '首屏与栏目结构']).join('、')}）`,
          )
          .join('\n')
      : '未指定外部参考网址，请直接按下方视觉参考模板与 `ui-ux-design-system` 高阶规范执行。';

  const realMaterialsBlock = bp.realBusinessMaterials?.trim()
    ? `\n## 5. 用户提供的真实企业/站点原始资料（优先使用，严禁篡改事实）\n${bp.realBusinessMaterials.trim().slice(0, 6000)}\n`
    : '';

  const objectResearchBlock = objectContextSummary?.trim()
    ? `\n## 6. 关联运营项目调研资产（Object → Site 真实定位、差异化、买家画像与词库，必须深度融入首页与内页文案）\n${objectContextSummary.trim().slice(0, 7500)}\n`
    : '';

  const skillMd = `---
name: site-build-blueprint
description: 站点「${bp.displayName || siteKey}」的专属建站蓝图（类型：${siteTypeSpec.name}）、功能模块契约、参考网站与视觉设计约束。构建或改版前必读。
---

# ${bp.displayName || siteKey} — 站点专属建站蓝图

## 1. 站点定位与基础配置
- **站点标识 / CMS 命名空间**：\`${siteKey}\`（集合前缀 \`${ns}_*\`）
- **站点类型**：**${siteTypeSpec.name}**（\`${bp.siteType}\`）— ${siteTypeSpec.description}
- **核心建站主题**：${bp.topic || '（以首轮指令为准）'}
- **行业/领域定位**：${industryLabel}
- **品牌色板**：主色 \`${bp.primaryColor}\` · 辅色 \`${bp.accentColor}\` · 表面模式 \`${bp.surfaceMode}\` · DaisyUI 基础主题 \`${bp.daisyTheme}\`
- **品牌 Logo**：${bp.logoPath ? `已上传至 \`${bp.logoPath}\`` : '未上传，请采用专业无衬线排版 + `@lucide/astro` 矢量徽标'}
- **目标语种**：\`${bp.locales.join(', ')}\`（默认：\`${bp.defaultLocale}\`）
- **联系邮箱 / WhatsApp**：${bp.contactEmail || '（未填）'} / ${bp.whatsapp || '（未填）'}
- **CRM 在线客服挂件**：${bp.enableCrmWidget ? `已启用（${crmOrigin || '站内 CRM 咨询浮窗'}，已在 site.config.json 写入 crmWidget 配置并在 BaseLayout.astro 渲染，请保持可用且视觉协调）` : '未启用'}
- **会员鉴权与动静缓存**：${hasMemberFeature ? '已启用会员功能：登录/发帖/个人中心路由必须传 `noStore={true}` 并遵守 `middleware.ts` 会员 Cookie 旁路策略' : '公开静态展示为主，默认享受 48h 边缘 HTML 缓存'}

## 2. 已勾选的功能栏目与数据契约（共 ${activeModules.length} 项）
数据契约已确定性写入 \`src/data/contracts/collections.contract.ts\`，严禁违反 CMS 三层字段铁律：
${moduleLines}

## 3. 参考网站（构建前优先抓取结构与视觉信号）
${refLines}
${refSites.length > 0 ? '\n> 执行要求：动手写代码前，先调用 `webdesign_inspect_reference_site`（或已安装的 `firecrawl`/`crawl4ai`/`scrapling`）分析上述参考站的导航、章节节奏与配色质感，严禁照抄对方商标与版权图片。' : ''}

## 4. 视觉参考模板与商业审美要求
${template ? template.agentDesignPrompt : '采用现代克制的商业级设计体系。'}
- 必须严格遵守 \`.agents/skills/ui-ux-design-system/SKILL.md\` 与 \`.agents/skills/modern-layout-archetypes/SKILL.md\`（反 Emoji 图标、反紫粉霓虹俗套渐变、零裂图、呼吸留白与视觉节奏交替）。
- 构建完成后必须运行 \`npx astro check\`、\`webdesign_audit_seo_geo\` 与 \`webdesign_audit_ui_quality\` 三重校验！
${realMaterialsBlock}${objectResearchBlock}`;

  for (const rel of SKILL_SYNC_DIRS) {
    const destDir = join(siteDir, rel);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(join(destDir, 'SKILL.md'), skillMd, 'utf8');
  }

  // 5. 同步生成透明可读的首轮建站提示词（直接内联蓝图、视觉配方、参考站与真实业务资料，防止 Agent 偷懒拿模板交差）
  const initialPrompt = buildInitialBuildPrompt(
    siteKey,
    bp,
    siteTypeSpec,
    activeModules,
    refSites,
    tplManifest,
    { template, objectContextSummary },
  );

  return {
    blueprint: bp,
    contractCount: contractList.length,
    skillPath: '.agents/skills/site-build-blueprint/SKILL.md',
    skillMarkdown: skillMd,
    initialPrompt,
  };
}

function buildInitialBuildPrompt(
  siteKey,
  bp,
  siteTypeSpec,
  activeModules,
  refSites,
  tplManifest = null,
  extra = {},
) {
  const { template = null, objectContextSummary = '' } = extra;
  const refStep =
    refSites.length > 0
      ? `\n2. **【必须执行】抓取并拆解用户指定的参考网站**：立即调用 \`webdesign_inspect_reference_site\`（或已安装的 \`firecrawl\`）抓取以下参考站首页，提取其视觉配色气质、导航层级、Hero 版式与章节节奏，并落实到你的页面设计中（严禁照抄商标与版权图）：\n${refSites
          .map((r) => `   - ${r.url}（参考重点：${(r.aspects || ['视觉配色与排版', '首屏与栏目结构']).join('、')}）`)
          .join('\n')}`
      : '';

  const navSummary = activeModules
    .filter((m) => m.navItem)
    .map((m) => `${m.name} (\`${m.navItem.href}\`)`)
    .join('、');

  const customGuide = tplManifest?.agentBuildGuide;
  const homepageDirective =
    customGuide?.homepageArchitecture ||
    '**彻底重构首页源码（若 B2B 首页由 `seed/pages/home.json` 驱动，须同步重写 `seed/pages/home.json` 或首页组件）**，严禁保留任何模板演示品牌词与占位文案！至少打造 6 个视觉节奏交替的高定章节：高对比 Hero 首屏 → 信任指标数据条 → 核心能力 Bento 网格 → 精选产品/方案展示 → 客户案例与量化成果 → 常见问答 FAQ → 深色高转化收口 CTA Banner。';
  const seedDirective =
    customGuide?.seedDataGuide ||
    `将 100% 贴合目标站点主题的多语种（${bp.locales.join(', ')}）真实业务数据重写至 \`seed/*.json\`，彻底清除所有演示品牌、演示商品与演示文章；`;
  const extraRules =
    Array.isArray(customGuide?.keyChecklist) && customGuide.keyChecklist.length > 0
      ? `\n【本站点类型专属构建要点（${tplManifest.name || siteTypeSpec.name}）】\n${customGuide.keyChecklist.map((line) => `- ${line}`).join('\n')}\n`
      : '';

  const visualPromptBlock = template?.agentDesignPrompt
    ? `\n【选定的视觉参考模板设计指令（必须落地）】\n${template.agentDesignPrompt}\n`
    : '';

  const realMaterialsSnippet = bp.realBusinessMaterials?.trim()
    ? `\n【用户提供的真实业务资料（必须优先写入首页与 seed 数据）】\n${bp.realBusinessMaterials.trim().slice(0, 2000)}\n`
    : '';

  const objectResearchSnippet = objectContextSummary?.trim()
    ? `\n【关联运营项目调研摘要（必须融入页面定位与文案）】\n${objectContextSummary.trim().slice(0, 2000)}\n`
    : '';

  return `请为站点「${bp.displayName || siteKey}」（类型：${siteTypeSpec.name}，目录 \`${siteKey}\`）完成首版商业旗舰级网站深度定制构建。

【⚠️ 铁律警告：当前工程只是未改造的通用演示模板（Demo Starter），绝非已完成状态！】
- 严禁把模板现有的演示页面和演示数据当作“已完成”直接汇报！
- 你必须实质性修改源码文件与全部 \`seed/*.json\`：彻底替换模板演示品牌（如 PrecisionTech / FlowPulse / Signal & Craft / BenchMark Pick / PulseWire / ClearDocs / CraftCircle / Custom Studio Site 等），注入下方品牌配色、站点主题、参考站风格与多语种真实内容。
- 若未实际修改代码与数据，\`webdesign_audit_ui_quality\` 的“模板演示数据清零”检查将强制报错拦截。

【核心建站蓝图】
- **品牌/站点名**：${bp.displayName || siteKey}${bp.slogan ? `（Slogan：${bp.slogan}）` : ''}
- **核心建站主题**：${bp.topic || '请结合蓝图配置构建专业商业级网站'}
- **品牌配色与主题**：主色 \`${bp.primaryColor}\` · 辅色 \`${bp.accentColor}\` · 表面模式 \`${bp.surfaceMode}\` · DaisyUI \`${bp.daisyTheme}\`
- **目标语种**：${bp.locales.join(', ')}（默认：${bp.defaultLocale}）
- **必须落地且零 404 的栏目**：${navSummary || activeModules.map((m) => m.name).join('、')}
${visualPromptBlock}${extraRules}${realMaterialsSnippet}${objectResearchSnippet}
【强制执行顺序】
1. 快速阅读 \`.agents/skills/site-build-blueprint/SKILL.md\` 与 \`.agents/skills/ui-ux-design-system/SKILL.md\` 获取完整字段契约与审美规范（探索读取不超过 5 步）。${refStep}
${refSites.length > 0 ? '3' : '2'}. **实质重构视觉系统与首页（必须写入代码文件）**：
   - 修改 \`src/styles/global.css\`，注入 \`@plugin "daisyui/theme"\` 品牌主辅色（\`${bp.primaryColor}\` / \`${bp.accentColor}\`）与现代排版层级；
   - 定制升级顶栏 Header 与页脚 Footer，体现目标品牌气质与完整多语种切换；
   - ${homepageDirective}
${refSites.length > 0 ? '4' : '3'}. **全面重写多语种业务数据与核心内页**：
   - ${seedDirective}
   - 核验 \`site.config.json\` 中 \`navigation\` 的每一个链接均有对应页面且风格统一、零 404。
${refSites.length > 0 ? '5' : '4'}. **交付前三重门禁校验与变更汇报**：运行 \`npx astro check\`、\`webdesign_audit_ui_quality\`（必须通过“模板演示数据清零”与零 404 校验）与 \`webdesign_audit_seo_geo\`，全部通过后，在回复中明确列出**你实际修改的文件清单**、**参考站设计借鉴点**与预览路径。`;
}

/**
 * 包装用户实际发送的对话指令（追加无头防阻塞规则、元素精准定位上下文与附件说明）。
 */
export function wrapUserTurnPrompt({
  siteKey,
  userMessage,
  activePreviewPath = '',
  pickedElement = null,
  attachments = [],
}) {
  const parts = [String(userMessage || '').trim()];

  if (pickedElement && (pickedElement.sourceFile || pickedElement.tag)) {
    const loc = pickedElement.sourceFile
      ? `${pickedElement.sourceFile}${pickedElement.sourceLoc ? `:${pickedElement.sourceLoc}` : ''}`
      : `页面 ${pickedElement.pathname || activePreviewPath}`;
    parts.push(
      `\n【用户点选定位的目标元素】\n- 位置：\`${loc}\`\n- 标签：\`<${pickedElement.tag || 'element'}>\`\n- 当前文字摘要：「${pickedElement.text || ''}」\n请优先精准修改该元素对应的源码位置。`,
    );
  } else if (activePreviewPath) {
    parts.push(`\n（用户当前预览路由：\`${activePreviewPath}\`）`);
  }

  if (attachments.length > 0) {
    parts.push(
      `\n【随指令上传的参考文件】\n${attachments.map((a) => `- \`${a.relPath}\`（${a.name}）`).join('\n')}`,
    );
  }

  parts.push(
    `\n【无头工作台执行规范】\n- 请勿调用等待人工确认的挂起提问工具，按专业网站设计师与架构师最佳实践直接落地代码；\n- 严禁使用 Emoji 充当 UI 图标，严禁引用不存在的本地图片路径；\n- 修改完成后请确保 \`npx astro check\` 无类型错误。`,
  );

  return parts.join('\n');
}
