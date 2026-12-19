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
import { resolveDefaultDeployTarget } from './site-types.mjs';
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

/**
 * 将 site.config.navigation 同步为 CMS seed（nav_menu + nav_menu_item），保证三方同源。
 */
export function syncNavigationSeeds(siteDir, ns, navItems, locales = ['en-US']) {
  const seedDir = join(siteDir, 'seed');
  mkdirSync(seedDir, { recursive: true });
  const items = Array.isArray(navItems) ? navItems : [];
  const localeList = (Array.isArray(locales) && locales.length ? locales : ['en-US']).map(String);
  const menuLocales = {};
  for (const loc of localeList) {
    menuLocales[loc] = {
      name: loc.startsWith('zh') ? '主导航' : 'Primary navigation',
      location: 'header',
      status: 'published',
    };
  }
  writeJsonPretty(join(seedDir, 'nav_menu.json'), {
    collectionSlug: `${ns}_nav_menu`,
    items: [
      {
        languageGroupKey: `${ns}-nav-menu-header`,
        locales: menuLocales,
      },
    ],
  });

  const navSeedItems = items.map((item, index) => {
    const key = String(item?.key || `nav_${index + 1}`).trim() || `nav_${index + 1}`;
    const href = String(item?.href || '/').trim() || '/';
    const labels =
      item?.labels && typeof item.labels === 'object' ? item.labels : { 'en-US': key, 'zh-CN': key };
    const localesPayload = {};
    for (const loc of localeList) {
      const label =
        labels[loc] ||
        labels['en-US'] ||
        labels['zh-CN'] ||
        Object.values(labels)[0] ||
        key;
      localesPayload[loc] = {
        label: String(label),
        href,
        sort_order: index,
        status: 'published',
        menu_location: 'header',
        menu_key: 'header',
      };
    }
    return {
      languageGroupKey: `${ns}-nav-item-${key}`,
      locales: localesPayload,
    };
  });
  writeJsonPretty(join(seedDir, 'nav_menu_item.json'), {
    collectionSlug: `${ns}_nav_menu_item`,
    items: navSeedItems,
  });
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

  const deployTarget = resolveDefaultDeployTarget(
    siteType.id,
    positioning.deployTarget || siteCfg.deployTarget || '',
  );

  return {
    version: 2,
    siteKey,
    siteType: siteType.id,
    deployTarget,
    ...(positioning.deployTargetReason || siteCfg.deployTargetReason
      ? {
          deployTargetReason: String(
            positioning.deployTargetReason || siteCfg.deployTargetReason || '',
          ).trim(),
        }
      : {}),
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
  const deployTarget = resolveDefaultDeployTarget(
    siteType,
    existing.deployTarget || siteCfg.deployTarget || fallback.deployTarget,
  );
  return {
    ...fallback,
    ...existing,
    siteKey,
    siteType,
    deployTarget,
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
    deployTarget: resolveDefaultDeployTarget(
      lockedSiteType,
      patch.deployTarget || current.deployTarget,
    ),
    // Once true, never clear via a stale client patch (update-build mode depends on this)
    hasBuiltOnce: Boolean(current.hasBuiltOnce || patch.hasBuiltOnce),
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
  const deployTarget = resolveDefaultDeployTarget(bp.siteType, bp.deployTarget);
  writeJsonPretty(siteCfgPath, {
    ...existingCfg,
    siteKey: ns,
    siteType: bp.siteType,
    deployTarget,
    ...(bp.deployTargetReason ? { deployTargetReason: bp.deployTargetReason } : {}),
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

  // 2.5 导航 seed 与 site.config.navigation 同源
  syncNavigationSeeds(siteDir, ns, navItems, bp.locales || ['en-US']);

  // 3. 同步 seed/seed.manifest.json 语种与实际存在的 seedOrder
  const manifestPath = join(siteDir, 'seed', 'seed.manifest.json');
  const existingManifest = readJsonSafe(manifestPath, null);
  if (existingManifest) {
    const candidateSeeds = activeModules
      .filter((m) => !m.isFeatureOnly && m.apiMode !== 'submit_only')
      .map((m) => `${m.logical}.json`)
      .filter((f) => existsSync(join(siteDir, 'seed', f)));
    // 导航 seed 固定插在 company_info 之后
    const withNav = [];
    const seen = new Set();
    const pushSeed = (name) => {
      if (!name || seen.has(name)) return;
      if (!existsSync(join(siteDir, 'seed', name))) return;
      seen.add(name);
      withNav.push(name);
    };
    pushSeed('company_info.json');
    pushSeed('nav_menu.json');
    pushSeed('nav_menu_item.json');
    for (const f of candidateSeeds) pushSeed(f);
    const nextSeedOrder =
      withNav.length > 0 ? withNav : existingManifest.seedOrder || ['company_info.json'];
    writeJsonPretty(manifestPath, {
      ...existingManifest,
      locales: bp.locales,
      seedOrder: nextSeedOrder,
    });
  }

  // 4. Generate site-specific SKILL.md (English; user-entered topic/materials kept as-is)
  const industry = getIndustryPreset(bp.industryId);
  const isUpdateBuild = Boolean(bp.hasBuiltOnce);
  const industryLabel =
    bp.siteType === 'b2b'
      ? bp.industryId === 'custom' && bp.customIndustryName?.trim()
        ? `Custom industry: ${bp.customIndustryName.trim()}`
        : `${industry.id} — ${industry.name} (${industry.tagline})`
      : `Site type focus: ${siteTypeSpec.id}`;
  const template = findVisualRecipeById(bp.templateId);
  const hasMemberFeature = selectedSet.has('member_auth');

  const moduleLines = activeModules
    .map((m) => {
      const model = m.isFeatureOnly
        ? 'feature-only (no CMS collection)'
        : `collection \`${ns}_${m.logical}\` · model \`${m.reuseGlobalModel ? m.modelSlug : `${ns}_${m.modelSlug}`}\``;
      return `- **${m.logical || m.id}** (${model}): ${m.shortDesc}; route \`${m.routeHint}\``;
    })
    .join('\n');

  const refSites = (bp.referenceSites || []).filter((r) => r && String(r.url || '').trim());
  const defaultAspects = ['visual palette & typography', 'hero & section rhythm'];
  const refLines =
    refSites.length > 0
      ? refSites
          .map(
            (r, i) =>
              `${i + 1}. \`${String(r.url).trim()}\` (focus: ${(r.aspects || defaultAspects).join(', ')})`,
          )
          .join('\n')
      : 'No external reference URLs. Follow the visual recipe below and `ui-ux-design-system`.';

  const realMaterialsBlock = bp.realBusinessMaterials?.trim()
    ? `\n## 5. User-provided business materials (prefer these facts; do not invent)\n${bp.realBusinessMaterials.trim().slice(0, 6000)}\n`
    : '';

  const objectResearchBlock = objectContextSummary?.trim()
    ? `\n## 6. Linked Object research assets (positioning, differentiation, buyer persona — weave into copy)\n${objectContextSummary.trim().slice(0, 7500)}\n`
    : '';

  const skillModeLine = isUpdateBuild
    ? 'Incremental update blueprint for an already-built site. Apply blueprint deltas; preserve unrelated user edits.'
    : 'First-build blueprint for this site. Read before implementing the initial commercial site.';

  const skillMd = `---
name: site-build-blueprint
description: Site-specific blueprint for "${bp.displayName || siteKey}" (type: ${siteTypeSpec.id}). Modules, references, and visual constraints. Required before build or update.
---

# ${bp.displayName || siteKey} — Site Build Blueprint

> ${skillModeLine}
> Agent replies to the user should follow the user's system/UI language. Keep code, paths, identifiers, and this skill in English.

## 1. Positioning & base config
- **Site key / CMS namespace**: \`${siteKey}\` (collection prefix \`${ns}_*\`)
- **Site type**: **${siteTypeSpec.id}** (\`${bp.siteType}\`) — ${siteTypeSpec.description}
- **Topic**: ${bp.topic || '(see the active build prompt)'}
- **Industry**: ${industryLabel}
- **Palette**: primary \`${bp.primaryColor}\` · accent \`${bp.accentColor}\` · surface \`${bp.surfaceMode}\` · DaisyUI \`${bp.daisyTheme}\`
- **Logo**: ${bp.logoPath ? `uploaded at \`${bp.logoPath}\`` : 'not uploaded — use professional sans typography + `@lucide/astro` marks'}
- **Locales**: \`${bp.locales.join(', ')}\` (default \`${bp.defaultLocale}\`)
- **Contact email / WhatsApp**: ${bp.contactEmail || '(empty)'} / ${bp.whatsapp || '(empty)'}
- **CRM widget**: ${bp.enableCrmWidget ? `enabled (${crmOrigin || 'in-site CRM float'}; keep usable and visually consistent)` : 'disabled'}
- **Membership / cache**: ${hasMemberFeature ? 'member features on — login/profile/post routes must use `noStore={true}` and respect `middleware.ts` member cookie bypass' : 'public static pages — default 48h edge HTML cache'}

## 2. Selected modules & data contract (${activeModules.length})
Contract is written to \`src/data/contracts/collections.contract.ts\`. Do not invent CMS fields outside the contract:
${moduleLines}

## 3. Reference sites
${refLines}
${refSites.length > 0 ? '\n> Before coding, call `webdesign_inspect_reference_site` (or installed `firecrawl` / `crawl4ai` / `scrapling`) to study nav, section rhythm, and palette. Never copy trademarks or copyrighted assets.' : ''}

## 4. Visual recipe & quality bar
${template ? template.agentDesignPrompt : 'Use a modern, restrained commercial design system.'}
- Follow \`.agents/skills/ui-ux-design-system/SKILL.md\` and \`.agents/skills/modern-layout-archetypes/SKILL.md\` (no emoji-as-icons, no purple/neon clichés, zero broken images, intentional whitespace).
- Before finishing, run \`npx astro check\`, \`webdesign_audit_seo_geo\`, and \`webdesign_audit_ui_quality\`.
${realMaterialsBlock}${objectResearchBlock}`;

  for (const rel of SKILL_SYNC_DIRS) {
    const destDir = join(siteDir, rel);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(join(destDir, 'SKILL.md'), skillMd, 'utf8');
  }

  // 5. Build prompt (initial vs incremental update) — English for agent execution
  const initialPrompt = isUpdateBuild
    ? buildUpdateBuildPrompt(siteKey, bp, siteTypeSpec, activeModules, refSites, tplManifest, {
        template,
        objectContextSummary,
      })
    : buildInitialBuildPrompt(siteKey, bp, siteTypeSpec, activeModules, refSites, tplManifest, {
        template,
        objectContextSummary,
      });

  return {
    blueprint: bp,
    contractCount: contractList.length,
    skillPath: '.agents/skills/site-build-blueprint/SKILL.md',
    skillMarkdown: skillMd,
    initialPrompt,
    buildMode: isUpdateBuild ? 'update' : 'initial',
  };
}

function sharedPromptBlocks(bp, siteTypeSpec, activeModules, refSites, tplManifest, extra) {
  const { template = null, objectContextSummary = '' } = extra;
  const navSummary = activeModules
    .filter((m) => m.navItem)
    .map((m) => `${m.logical || m.name} (\`${m.navItem.href}\`)`)
    .join(', ');

  const customGuide = tplManifest?.agentBuildGuide;
  const homepageDirective =
    customGuide?.homepageArchitecture ||
    '**Fully rewrite** `src/pages/[locale]/index.astro`. Remove all demo brand copy. Deliver at least 6 alternating sections: high-contrast Hero → trust metrics → capability bento → featured products/solutions → case studies → FAQ → conversion CTA banner.';
  const seedDirective =
    customGuide?.seedDataGuide ||
    `Rewrite multilingual seed data (\`${bp.locales.join(', ')}\`) into \`seed/*.json\` for this site topic; purge every demo brand, product, and article.`;
  const extraRules =
    Array.isArray(customGuide?.keyChecklist) && customGuide.keyChecklist.length > 0
      ? `\n[Site-type checklist — ${tplManifest?.name || siteTypeSpec.id}]\n${customGuide.keyChecklist.map((line) => `- ${line}`).join('\n')}\n`
      : '';

  const visualPromptBlock = template?.agentDesignPrompt
    ? `\n[Selected visual recipe — apply in code]\n${template.agentDesignPrompt}\n`
    : '';

  const realMaterialsSnippet = bp.realBusinessMaterials?.trim()
    ? `\n[User-provided business materials — prefer for homepage + seed]\n${bp.realBusinessMaterials.trim().slice(0, 2000)}\n`
    : '';

  const objectResearchSnippet = objectContextSummary?.trim()
    ? `\n[Linked Object research summary — weave into positioning & copy]\n${objectContextSummary.trim().slice(0, 2000)}\n`
    : '';

  const defaultAspects = ['visual palette & typography', 'hero & section rhythm'];
  const refStep =
    refSites.length > 0
      ? `\n2. **Inspect reference sites**: call \`webdesign_inspect_reference_site\` (or installed \`firecrawl\`) on each URL below; extract palette, nav hierarchy, hero layout, and section rhythm; apply without copying trademarks or copyrighted assets:\n${refSites
          .map((r) => `   - ${r.url} (focus: ${(r.aspects || defaultAspects).join(', ')})`)
          .join('\n')}`
      : '';

  const replyLocaleHint =
    '\nReply to the user in their preferred UI language (see replyLocale if provided). Keep code, paths, and identifiers in English.\n';

  return {
    navSummary,
    homepageDirective,
    seedDirective,
    extraRules,
    visualPromptBlock,
    realMaterialsSnippet,
    objectResearchSnippet,
    refStep,
    replyLocaleHint,
    moduleList: navSummary || activeModules.map((m) => m.logical || m.name).join(', '),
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
  const b = sharedPromptBlocks(bp, siteTypeSpec, activeModules, refSites, tplManifest, extra);
  const n = refSites.length > 0;

  return `Build the first commercial site for "${bp.displayName || siteKey}" (type: ${siteTypeSpec.id}, dir \`${siteKey}\`).
${b.replyLocaleHint}
[CRITICAL] This repo is still an unmodified demo starter — not a finished site.
- Do NOT treat existing demo pages/data as done.
- Substantively edit source files and all \`seed/*.json\`: replace demo brands (PrecisionTech / FlowPulse / Signal & Craft / BenchMark Pick / PulseWire / ClearDocs / CraftCircle / Custom Studio Site, etc.) with the blueprint below.
- If code/data are unchanged, \`webdesign_audit_ui_quality\` will fail the "demo data cleared" gate.

[Blueprint]
- Brand / site name: ${bp.displayName || siteKey}${bp.slogan ? ` (slogan: ${bp.slogan})` : ''}
- Topic: ${bp.topic || 'Build a professional commercial site from the blueprint'}
- Palette: primary \`${bp.primaryColor}\` · accent \`${bp.accentColor}\` · surface \`${bp.surfaceMode}\` · DaisyUI \`${bp.daisyTheme}\`
- Locales: ${bp.locales.join(', ')} (default: ${bp.defaultLocale})
- Nav modules (zero 404): ${b.moduleList}
- Deploy target: \`${bp.deployTarget || siteTypeSpec.defaultDeployTarget || 'pages'}\` — ${
    (bp.deployTarget || siteTypeSpec.defaultDeployTarget) === 'workers_static_assets'
      ? 'community/dynamic SSR → \`npm run build\` must emit \`dist/server/entry.mjs\` (Workers)'
      : 'display site → build for traditional Cloudflare Pages (static Direct Upload; NO \`dist/server/entry.mjs\`). Prefer SSG/prerender for SEO/GEO and edge HTML cache.'
  }
${b.visualPromptBlock}${b.extraRules}${b.realMaterialsSnippet}${b.objectResearchSnippet}
[Execution order]
1. Skim \`.agents/skills/site-build-blueprint/SKILL.md\` and \`.agents/skills/ui-ux-design-system/SKILL.md\` (≤5 explore steps).${b.refStep}
${n ? '3' : '2'}. **Rewrite visual system + homepage (write files)**:
   - Update \`src/styles/global.css\` with DaisyUI theme colors (\`${bp.primaryColor}\` / \`${bp.accentColor}\`) and typography;
   - Customize Header/Footer for brand + full locale switcher;
   - ${b.homepageDirective}
${n ? '4' : '3'}. **Rewrite multilingual data + interior pages**:
   - ${b.seedDirective}
   - Keep \`seed/nav_menu.json\` + \`seed/nav_menu_item.json\` aligned with \`site.config.json\` navigation (same labels/hrefs).
   - Ensure every \`site.config.json\` navigation link has a matching page (zero 404).
${n ? '5' : '4'}. **Gates + report**: run \`npx astro check\`, \`webdesign_audit_ui_quality\` (demo-data + 404 gates), \`webdesign_audit_seo_geo\`. Then list **files you changed**, **reference-site takeaways**, and preview paths.`;
}

function buildUpdateBuildPrompt(
  siteKey,
  bp,
  siteTypeSpec,
  activeModules,
  refSites,
  tplManifest = null,
  extra = {},
) {
  const b = sharedPromptBlocks(bp, siteTypeSpec, activeModules, refSites, tplManifest, extra);
  const n = refSites.length > 0;

  return `INCREMENTAL UPDATE for site "${bp.displayName || siteKey}" (type: ${siteTypeSpec.id}, dir \`${siteKey}\`, deployTarget: \`${bp.deployTarget || siteTypeSpec.defaultDeployTarget || 'pages'}\`). The site has already been built once — do NOT rebuild from scratch. Keep navigation seed (\`seed/nav_menu*.json\`) aligned with \`site.config.json\` navigation.
${b.replyLocaleHint}
[Update mode rules]
- Diff the updated blueprint against the current codebase; change only what the blueprint / materials imply.
- Preserve unrelated user edits, custom pages, and working integrations.
- Prefer surgical patches over rewriting whole files unless the blueprint clearly requires a redesign of that area.
- Re-run quality gates only after applying the deltas.

[Updated blueprint]
- Brand / site name: ${bp.displayName || siteKey}${bp.slogan ? ` (slogan: ${bp.slogan})` : ''}
- Topic: ${bp.topic || '(unchanged unless materials say otherwise)'}
- Palette: primary \`${bp.primaryColor}\` · accent \`${bp.accentColor}\` · surface \`${bp.surfaceMode}\` · DaisyUI \`${bp.daisyTheme}\`
- Locales: ${bp.locales.join(', ')} (default: ${bp.defaultLocale})
- Modules / nav: ${b.moduleList}
${b.visualPromptBlock}${b.extraRules}${b.realMaterialsSnippet}${b.objectResearchSnippet}
[Execution order]
1. Read \`.agents/skills/site-build-blueprint/SKILL.md\` and identify deltas vs current \`site.config.json\`, styles, pages, and \`seed/*.json\`.${b.refStep}
${n ? '3' : '2'}. Apply targeted updates (theme tokens, Header/Footer, homepage sections, new/removed routes, seed content) matching the blueprint.
${n ? '4' : '3'}. Sync \`collections.contract.ts\` / navigation if modules changed; keep zero 404.
${n ? '5' : '4'}. Run \`npx astro check\`, \`webdesign_audit_ui_quality\`, \`webdesign_audit_seo_geo\`. Report **only files you changed** and what blueprint deltas drove each change.`;
}

/**
 * Wrap a user chat turn with headless rules, pick-context, attachments (English).
 * User message text is preserved as-is.
 */
export function wrapUserTurnPrompt({
  siteKey,
  userMessage,
  activePreviewPath = '',
  pickedElement = null,
  attachments = [],
  replyLocale = '',
}) {
  const parts = [String(userMessage || '').trim()];
  const locale = String(replyLocale || '').trim();

  if (pickedElement && (pickedElement.sourceFile || pickedElement.tag)) {
    const loc = pickedElement.sourceFile
      ? `${pickedElement.sourceFile}${pickedElement.sourceLoc ? `:${pickedElement.sourceLoc}` : ''}`
      : `page ${pickedElement.pathname || activePreviewPath}`;
    const localeLine = pickedElement.locale ? `\n- UI locale: \`${pickedElement.locale}\`` : '';
    parts.push(
      `\n[Picked element]\n- Location: \`${loc}\`\n- Tag: \`<${pickedElement.tag || 'element'}>\`${localeLine}\n- Page: \`${pickedElement.pathname || activePreviewPath || '/'}\`\n- Text: "${pickedElement.text || ''}"\nPrefer editing the matching seed/CMS field for copy (all locales) or Astro skin for layout/style. Do not invent trademarks.`,
    );
  } else if (activePreviewPath) {
    parts.push(`\n(Current preview route: \`${activePreviewPath}\`)`);
  }

  if (attachments.length > 0) {
    parts.push(
      `\n[Attachments]\n${attachments.map((a) => `- \`${a.relPath}\` (${a.name})`).join('\n')}`,
    );
  }

  parts.push(
    `\n[Headless studio rules]\n- Do not call tools that wait for human confirmation; implement as a senior web designer/architect.\n- No emoji-as-UI-icons; no references to missing local image paths.\n- After edits, ensure \`npx astro check\` is clean.\n- Reply to the user in ${locale || "the user's UI language"}; keep code/paths in English.`,
  );

  return parts.join('\n');
}

/**
 * 只读编译当前蓝图对应的构建提示词（不写盘），用于会话记录自愈等场景。
 * @param {'initial'|'update'|'auto'} [mode='auto']
 */
export function peekSiteBuildPrompt(siteDir, siteKey, { mode = 'auto' } = {}) {
  const bp = readSiteBlueprint(siteDir, siteKey);
  const siteTypeSpec = getSiteTypeSpec(bp.siteType);
  const allowedModules = getModulesForSiteType(bp.siteType);
  const selectedSet = new Set(bp.selectedModules);
  const activeModules = allowedModules.filter((m) => selectedSet.has(m.id));
  const refSites = (bp.referenceSites || []).filter((r) => r && String(r.url || '').trim());
  const template = findVisualRecipeById(bp.templateId);
  // 与 materializeBlueprintIntoSite 一致：优先读站点内已安装模板 manifest
  const tplManifest = readTemplateManifest(siteDir);
  const isUpdate =
    mode === 'update' ? true : mode === 'initial' ? false : Boolean(bp.hasBuiltOnce);
  const extra = { template, objectContextSummary: '' };
  return isUpdate
    ? buildUpdateBuildPrompt(siteKey, bp, siteTypeSpec, activeModules, refSites, tplManifest, extra)
    : buildInitialBuildPrompt(siteKey, bp, siteTypeSpec, activeModules, refSites, tplManifest, extra);
}
