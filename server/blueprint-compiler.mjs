/**
 * 多类型站点蓝图编译器：
 * 1. 持久化 site.blueprint.json（支持 8 大站点类型、12+1 B2B 行业、多参考网站 URL、真实资料包、object 调研项目导入）；
 * 2. 确定性生成 100% 合规的 collections.contract.ts 与 site.config.json（含转化浮窗与埋点槽位）；
 * 3. 同步生成站点专属构建 Skill（.agents/skills/site-build-blueprint/SKILL.md）与可读可微调的首轮构建提示词，透明展示给用户确认。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
import {
  compileVisualSystemIntoSite,
  resolveFontPairing,
} from './visual-system.mjs';
import { searchOpenPhotos } from './photo-library.mjs';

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

const VISUAL_DENSITY = new Set(['airy', 'balanced', 'compact']);
const VISUAL_RADIUS = new Set(['sharp', 'soft', 'pill']);
const VISUAL_MOTION = new Set(['none', 'subtle', 'moderate']);
const VISUAL_HERO = new Set(['split', 'centered', 'fullscreen', 'editorial']);
const VISUAL_IMAGERY = new Set(['photo', 'product', 'geometric', 'mixed']);
const VISUAL_TEXTURE = new Set(['clean', 'hairline-grid', 'technical-dot', 'editorial-grain']);
const VISUAL_VARIANCE = new Set(['structured', 'balanced', 'editorial']);
const VISUAL_PHOTO_TREATMENT = new Set(['natural', 'tinted-subtle', 'duotone']);

/**
 * 按站点类型补齐视觉契约（材质方向，不规定章节顺序）。
 * @param {Record<string, unknown>|null|undefined} raw
 * @param {string} siteType
 */
export function normalizeVisualContract(raw, siteType = 'b2b') {
  const t = String(siteType || 'b2b');
  const defaultsByType = {
    b2b: { heroLayout: 'split', imagery: 'photo', density: 'balanced', motion: 'subtle', fontPairing: 'swiss-technical', surfaceTexture: 'hairline-grid', layoutVariance: 'balanced', photoTreatment: 'tinted-subtle' },
    landing: { heroLayout: 'centered', imagery: 'photo', density: 'airy', motion: 'moderate', fontPairing: 'modern-flagship', surfaceTexture: 'technical-dot', layoutVariance: 'editorial', photoTreatment: 'tinted-subtle' },
    news: { heroLayout: 'editorial', imagery: 'photo', density: 'compact', motion: 'none', fontPairing: 'editorial-serif', surfaceTexture: 'hairline-grid', layoutVariance: 'structured', photoTreatment: 'natural' },
    blog: { heroLayout: 'centered', imagery: 'photo', density: 'airy', motion: 'subtle', fontPairing: 'editorial-serif', surfaceTexture: 'editorial-grain', layoutVariance: 'editorial', photoTreatment: 'tinted-subtle' },
    affiliate: { heroLayout: 'split', imagery: 'product', density: 'balanced', motion: 'subtle', fontPairing: 'clean-clinical', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    qa: { heroLayout: 'centered', imagery: 'geometric', density: 'balanced', motion: 'none', fontPairing: 'clean-clinical', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    forum: { heroLayout: 'split', imagery: 'geometric', density: 'compact', motion: 'none', fontPairing: 'modern-flagship', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    custom: { heroLayout: 'split', imagery: 'mixed', density: 'balanced', motion: 'subtle', fontPairing: 'modern-flagship', surfaceTexture: 'hairline-grid', layoutVariance: 'balanced', photoTreatment: 'tinted-subtle' },
  };
  const d = defaultsByType[t] || defaultsByType.custom;
  const src = raw && typeof raw === 'object' ? raw : {};
  const pick = (set, value, fallback) => {
    const v = String(value || '').trim();
    return set.has(v) ? v : fallback;
  };
  const pairing = resolveFontPairing(src.fontPairing || d.fontPairing, src.fontDisplay, src.fontBody);
  return {
    fontPairing: pairing.id,
    fontDisplay: String(src.fontDisplay || pairing.displayFamily).trim() || pairing.displayFamily,
    fontBody: String(src.fontBody || pairing.bodyFamily).trim() || pairing.bodyFamily,
    density: pick(VISUAL_DENSITY, src.density, d.density),
    radius: pick(VISUAL_RADIUS, src.radius, 'soft'),
    motion: pick(VISUAL_MOTION, src.motion, d.motion),
    heroLayout: pick(VISUAL_HERO, src.heroLayout, d.heroLayout),
    imagery: pick(VISUAL_IMAGERY, src.imagery, d.imagery),
    surfaceTexture: pick(VISUAL_TEXTURE, src.surfaceTexture, d.surfaceTexture),
    layoutVariance: pick(VISUAL_VARIANCE, src.layoutVariance, d.layoutVariance),
    photoTreatment: pick(VISUAL_PHOTO_TREATMENT, src.photoTreatment, d.photoTreatment),
  };
}

function formatVisualContractBlock(vc, surfaceMode = 'light', variation = null) {
  const lines = [
    `- fontPairing: \`${vc.fontPairing}\` (display: \`${vc.fontDisplay}\` · body: \`${vc.fontBody}\`)`,
    `- surfaceMode: \`${surfaceMode}\` · surfaceTexture: \`${vc.surfaceTexture}\` · photoTreatment: \`${vc.photoTreatment}\``,
    `- density: \`${vc.density}\` · radius: \`${vc.radius}\` · motion: \`${vc.motion}\` · layoutVariance: \`${vc.layoutVariance}\``,
    `- heroLayout: \`${vc.heroLayout}\` · imagery: \`${vc.imagery}\``,
  ];
  if (variation) {
    lines.push(
      `- anti-convergence draw (\`${variation.seedHex}\`): nav \`${variation.navStyle}\` · feature rhythm \`${variation.featureRhythm}\` · footer \`${variation.footerStyle}\``,
    );
  }
  return lines.join('\n');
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

function buildLocaleFieldMap(locales, fieldBuilder) {
  const localeList = (Array.isArray(locales) && locales.length ? locales : ['en-US']).map(String);
  const localesPayload = {};
  for (const loc of localeList) {
    localesPayload[loc] = fieldBuilder(loc, loc.toLowerCase().startsWith('zh'));
  }
  return localesPayload;
}

/**
 * 为启用的 public_read 模块补齐缺失的 seed/{logical}.json（stub，供 Agent 改写）。
 * content_block 预置 hero / trust / features / cta 四块骨架。
 */
function contentBlockStubItems(ns, brand, locales, siteType = 'b2b') {
  const type = String(siteType || 'b2b');
  if (type === 'news') {
    return [
      {
        languageGroupKey: `${ns}-block-hero`,
        locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
          block_key: 'hero',
          title: isZh ? `${brand} 头条与快讯` : `${brand} headlines & briefings`,
          subtitle: isZh
            ? '请替换为媒体定位与频道价值主张。'
            : 'Replace with your newsroom positioning and channel value prop.',
          cta_label: isZh ? '订阅简报' : 'Subscribe',
          cta_url: '#subscribe',
          extra_json: { badge: isZh ? '7×24 资讯' : '24/7 Briefing' },
          status: 'published',
        })),
      },
      {
        languageGroupKey: `${ns}-block-cta`,
        locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
          block_key: 'cta',
          title: isZh ? '每日简报直达邮箱' : 'Get the daily briefing',
          subtitle: isZh ? '深度报道与快讯精选。' : 'Top stories and flash briefs.',
          cta_label: isZh ? '立即订阅' : 'Subscribe now',
          cta_url: '#subscribe',
          status: 'published',
        })),
      },
    ];
  }
  if (type === 'affiliate') {
    return [
      {
        languageGroupKey: `${ns}-block-hero`,
        locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
          block_key: 'hero',
          title: isZh ? `${brand} 客观评测与对比` : `${brand} honest reviews & comparisons`,
          subtitle: isZh
            ? '请替换为测试方法论与选购承诺。'
            : 'Replace with your testing methodology and buying promise.',
          cta_label: isZh ? '查看榜单' : 'See rankings',
          cta_url: '/roundups',
          extra_json: { badge: isZh ? '独立评测' : 'Independent Tests' },
          status: 'published',
        })),
      },
      {
        languageGroupKey: `${ns}-block-cta`,
        locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
          block_key: 'cta',
          title: isZh ? '不确定怎么选？' : 'Not sure which to pick?',
          subtitle: isZh ? '先看编辑精选对比。' : 'Start with our editor shortlist.',
          cta_label: isZh ? '打开对比矩阵' : 'Open comparison',
          cta_url: '/#compare',
          status: 'published',
        })),
      },
    ];
  }
  if (type === 'landing') {
    return [
      {
        languageGroupKey: `${ns}-block-hero`,
        locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
          block_key: 'hero',
          title: isZh ? `${brand} — 首屏即转化` : `${brand} — convert on first scroll`,
          subtitle: isZh
            ? '请替换为产品首发/投放页的核心承诺。'
            : 'Replace with your launch-page core promise.',
          cta_label: isZh ? '立即预约' : 'Get early access',
          cta_url: '#get-started',
          extra_json: { badge: isZh ? '产品首发' : 'Launch' },
          status: 'published',
        })),
      },
      {
        languageGroupKey: `${ns}-block-cta`,
        locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
          block_key: 'cta',
          title: isZh ? '开始试用' : 'Start now',
          subtitle: isZh ? '留下联系方式，我们尽快回复。' : 'Leave your details — we respond quickly.',
          cta_label: isZh ? '提交意向' : 'Request access',
          cta_url: '#get-started',
          status: 'published',
        })),
      },
    ];
  }
  // b2b / custom / default
  return [
    {
      languageGroupKey: `${ns}-block-hero`,
      locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
        block_key: 'hero',
        title: isZh ? `${brand} — 专业解决方案` : `${brand} — Professional Solutions`,
        subtitle: isZh
          ? '请将此 stub 替换为贴合业务的首屏价值主张。'
          : 'Replace this stub with a business-specific hero value proposition.',
        cta_label: isZh ? '联系我们' : 'Contact Us',
        cta_url: '/contact',
        extra_json: {
          badge: isZh ? '品牌官网' : 'Official Site',
          secondaryCta: isZh ? '了解更多' : 'Learn More',
          secondaryUrl: '/about',
        },
        status: 'published',
      })),
    },
    {
      languageGroupKey: `${ns}-block-features`,
      locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
        block_key: 'features',
        title: isZh ? '核心能力' : 'Core Capabilities',
        subtitle: isZh ? '按业务主题改写能力矩阵。' : 'Rewrite these capability cards for the offering.',
        extra_json: {
          items: [
            { title: isZh ? '能力一' : 'Capability One', desc: isZh ? '占位描述' : 'Placeholder' },
            { title: isZh ? '能力二' : 'Capability Two', desc: isZh ? '占位描述' : 'Placeholder' },
          ],
        },
        status: 'published',
      })),
    },
    {
      languageGroupKey: `${ns}-block-cta`,
      locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
        block_key: 'cta',
        title: isZh ? '准备好开始合作了吗？' : 'Ready to get started?',
        subtitle: isZh ? '告诉我们您的需求。' : 'Tell us your requirements.',
        cta_label: isZh ? '立即询盘' : 'Get a Quote',
        cta_url: '/contact',
        status: 'published',
      })),
    },
  ];
}

export function scaffoldMissingModuleSeeds(
  siteDir,
  ns,
  activeModules,
  locales = ['en-US'],
  displayName = '',
  siteType = 'b2b',
) {
  const seedDir = join(siteDir, 'seed');
  mkdirSync(seedDir, { recursive: true });
  const brand = String(displayName || ns || 'Site').trim() || 'Site';
  const modules = Array.isArray(activeModules) ? activeModules : [];

  for (const m of modules) {
    if (!m || m.isFeatureOnly || m.apiMode === 'submit_only') continue;
    const logical = String(m.logical || m.id || '').trim();
    if (!logical || logical === 'nav_menu' || logical === 'nav_menu_item') continue;
    const file = join(seedDir, `${logical}.json`);
    if (existsSync(file)) continue;

    if (logical === 'content_block') {
      writeJsonPretty(file, {
        collectionSlug: `${ns}_content_block`,
        items: contentBlockStubItems(ns, brand, locales, siteType),
      });
      continue;
    }

    if (logical === 'company_info') {
      writeJsonPretty(file, {
        collectionSlug: `${ns}_company_info`,
        items: [
          {
            languageGroupKey: `${ns}-company`,
            locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
              company_name: brand,
              slogan: isZh ? `${brand} 专业服务` : `${brand} Professional Services`,
              summary: isZh
                ? `${brand} 的企业简介占位文案，请替换为真实业务描述。`
                : `${brand} company summary placeholder — replace with real business copy.`,
              short_answer: isZh
                ? `${brand} 提供专业的行业解决方案。`
                : `${brand} provides professional industry solutions.`,
              email: '',
              phone: '',
              address: '',
              status: 'published',
            })),
          },
        ],
      });
      continue;
    }

    // 通用实体 stub：至少 1 条，带 slug/title/summary/status，便于 Agent 与 inject
    writeJsonPretty(file, {
      collectionSlug: `${ns}_${logical}`,
      items: [
        {
          languageGroupKey: `${ns}-${logical}-stub-1`,
          locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
            ...(logical === 'faq'
              ? {
                  question: isZh ? '示例问题（请替换）' : 'Sample question (replace)',
                  answer: isZh ? '示例回答（请替换）。' : 'Sample answer (replace).',
                }
              : {
                  slug: `${logical}-stub-1`,
                  title: isZh ? `${brand} ${logical} 示例` : `${brand} ${logical} sample`,
                  summary: isZh
                    ? `请将此 ${logical} stub 替换为真实业务内容。`
                    : `Replace this ${logical} stub with real business content.`,
                }),
            status: 'published',
            sort_order: 0,
          })),
        },
      ],
    });
  }
}

/**
 * seed.manifest seedOrder 按模块列表生成（不再只收录碰巧存在的文件）。
 */
export function syncSeedManifestFromModules(siteDir, activeModules, locales = ['en-US']) {
  const seedDir = join(siteDir, 'seed');
  mkdirSync(seedDir, { recursive: true });
  const manifestPath = join(seedDir, 'seed.manifest.json');
  const existingManifest = readJsonSafe(manifestPath, { version: 1, locales: [], seedOrder: [] }) || {
    version: 1,
    locales: [],
    seedOrder: [],
  };

  const withNav = [];
  const seen = new Set();
  const pushSeed = (name) => {
    if (!name || seen.has(name)) return;
    seen.add(name);
    withNav.push(name);
  };

  pushSeed('company_info.json');
  pushSeed('nav_menu.json');
  pushSeed('nav_menu_item.json');

  const modules = Array.isArray(activeModules) ? activeModules : [];
  for (const m of modules) {
    if (!m || m.isFeatureOnly || m.apiMode === 'submit_only') continue;
    const logical = String(m.logical || m.id || '').trim();
    if (!logical || logical === 'nav_menu' || logical === 'nav_menu_item' || logical === 'company_info') {
      continue;
    }
    pushSeed(`${logical}.json`);
  }

  // 磁盘上额外存在的 seed 文件追加到末尾，避免丢失 Agent 自定义文件
  try {
    for (const name of readdirSync(seedDir)) {
      if (!name.endsWith('.json') || name === 'seed.manifest.json') continue;
      pushSeed(name);
    }
  } catch {
    // ignore
  }

  writeJsonPretty(manifestPath, {
    ...existingManifest,
    version: existingManifest.version || 1,
    locales: Array.isArray(locales) && locales.length ? locales : existingManifest.locales || ['en-US'],
    seedOrder: withNav,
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
    visualContract: normalizeVisualContract(siteCfg.brand?.visualContract || tplDefaults.visualContract, siteType.id),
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
    visualContract: normalizeVisualContract(
      existing.visualContract || fallback.visualContract,
      siteType,
    ),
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
    visualContract: normalizeVisualContract(
      patch.visualContract !== undefined ? patch.visualContract : current.visualContract,
      lockedSiteType,
    ),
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
    | 'richtext'
    | 'image'
    | 'media'
    | 'json'
    | 'relation_single'
    | 'relation_multi'
    | 'reference'
    | 'multi_image'
    | 'multi_file'
    | 'radio'
    | 'select'
    | 'multi_select'
    | 'checkbox';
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
  const vc = normalizeVisualContract(bp.visualContract, bp.siteType);
  // 2.0 确定性编译 OKLCH 视觉系统（brand-tokens.css + design-tokens.json + global.css 挂载）
  const visualCompiled = compileVisualSystemIntoSite(siteDir, bp, vc);

  writeJsonPretty(siteCfgPath, {
    ...existingCfg,
    siteKey: ns,
    siteType: bp.siteType,
    deployTarget,
    ...(bp.deployTargetReason ? { deployTargetReason: bp.deployTargetReason } : {}),
    installedTemplateDir: bp.installedTemplateDir || existingCfg.installedTemplateDir || 'astro-site-starter',
    displayName: bp.displayName || existingCfg.displayName || siteKey,
    theme: 'brand',
    defaultLocale: bp.defaultLocale,
    locales: bp.locales,
    routingMode: bp.routingMode || existingCfg.routingMode || 'prefix_always',
    enabledModules: bp.selectedModules,
    brand: {
      ...(existingCfg.brand || {}),
      primaryColor: bp.primaryColor,
      accentColor: bp.accentColor,
      surfaceMode: visualCompiled.surfaceMode,
      tagline: bp.slogan || existingCfg.brand?.tagline || '',
      logo: bp.logoPath || existingCfg.brand?.logo || '',
      googleFontsUrl: visualCompiled.fontPairing.googleFontsUrl || '',
      visualContract: vc,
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

  // 2.6 按启用模块脚手架缺失的 public_read seed（含 content_block），并写完整 manifest
  scaffoldMissingModuleSeeds(
    siteDir,
    ns,
    activeModules,
    bp.locales || ['en-US'],
    bp.displayName || siteKey,
    bp.siteType || 'b2b',
  );
  syncSeedManifestFromModules(siteDir, activeModules, bp.locales || ['en-US']);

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
- **Palette**: primary \`${bp.primaryColor}\` · accent \`${bp.accentColor}\` · surface \`${visualCompiled.surfaceMode}\` · DaisyUI \`brand\` (pre-compiled OKLCH in \`src/styles/brand-tokens.css\` & \`src/data/design-tokens.json\`)
- **Visual contract** (material direction — pre-compiled in \`brand-tokens.css\`; takes precedence over generic recipe colors/hero defaults):
${formatVisualContractBlock(vc, visualCompiled.surfaceMode, visualCompiled.variation)}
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
${refSites.length > 0 ? '\n> Before coding, call `webdesign_inspect_reference_site` (or installed \`firecrawl\` / \`crawl4ai\` / \`scrapling\`) to study nav, section rhythm, and palette. Never copy trademarks or copyrighted assets.' : ''}

## 4. Visual recipe & quality bar
> **Priority rule**: \`src/styles/brand-tokens.css\` (OKLCH theme \`brand\`) and \`visualContract\` above override any hardcoded colors or hero-split assumptions inside the recipe text below. Use the recipe for industry trust elements and conversion flow.

${template ? template.agentDesignPrompt : 'Use a modern, restrained commercial design system.'}
- Follow \`.agents/skills/ui-ux-design-system/SKILL.md\` (**Floor / Reflex / Finish** gates) and \`.agents/skills/modern-layout-archetypes/SKILL.md\`.
- **Hero-first**: finish the first viewport (brand + headline + one sentence + CTA; fits cleanly inside 1280×800) before remaining sections.
- **Imagery & Open-License Photos**: prefer real uploaded media; when missing photos and \`visualContract.imagery\` allows photography, use curated open-license Wikimedia Commons photos below inside \`<div data-wd-slot>\` (apply \`photoTreatment: ${vc.photoTreatment}\`) and credit them in the footer; or use built-in visual frames/spec cards. Never fabricate broken local image paths or hotlink stock sites.
${searchOpenPhotos({ industryId: bp.industryId, siteType: bp.siteType, query: bp.topic, limit: 3 })
  .map((p) => `  - \`${p.title}\` (${p.aspect}, ${p.license}): ${p.url} — credit: \`${p.credit}\``)
  .join('\n')}
- Before finishing, run \`npx astro check\`, \`webdesign_audit_ui_quality\` (with \`includeRender=true\` when preview is running; Floor must pass), \`webdesign_audit_seo_geo\`, \`webdesign_audit_cms_readiness\`.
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
    `Compose \`src/pages/[locale]/index.astro\` for site type \`${bp.siteType || siteTypeSpec.id}\` using \`modern-layout-archetypes\` + seed/loaders. If \`content_block\` is enabled, drive Hero/CTA chrome via \`loadContentBlocks()\`; otherwise use entity loaders only. Do NOT hardcode bilingual marketing paragraphs.`;
  const seedDirective =
    customGuide?.seedDataGuide ||
    `Rewrite multilingual seed data (\`${bp.locales.join(', ')}\`) into \`seed/*.json\` for every enabled public_read module${
      (bp.selectedModules || []).includes('content_block')
        ? ' (incl. `content_block` with at least hero + cta keys)'
        : ''
    }. Purge every demo brand. Keep \`seed.manifest.json\` seedOrder aligned with modules.`;
  const extraRules =
    Array.isArray(customGuide?.keyChecklist) && customGuide.keyChecklist.length > 0
      ? `\n[Site-type checklist — ${tplManifest?.name || siteTypeSpec.id}]\n${customGuide.keyChecklist.map((line) => `- ${line}`).join('\n')}\n`
      : '';

  const visualPromptBlock = template?.agentDesignPrompt
    ? `\n[Selected visual recipe — apply in code]\n${template.agentDesignPrompt}\n`
    : '';

  const vc = normalizeVisualContract(bp.visualContract, bp.siteType || siteTypeSpec.id);
  const openPhotos = searchOpenPhotos({
    industryId: bp.industryId,
    siteType: bp.siteType || siteTypeSpec.id,
    query: bp.topic,
    limit: 3,
  });
  const visualContractBlock = `\n[Visual contract — pre-compiled into src/styles/brand-tokens.css & src/data/design-tokens.json]\n${formatVisualContractBlock(vc, bp.surfaceMode || 'light')}\n- **Compiled tokens first**: \`data-theme="brand"\` and \`src/styles/brand-tokens.css\` are already compiled with OKLCH palette, font pairing, radius, density, surface texture (\`.wd-surface-texture\`), and contrast hero tokens (\`.wd-hero-surface\`). Reuse these tokens instead of scattering hex colors.\n- **Hero-first**: brand name hero-level on first viewport; headline + one supporting sentence + primary CTA must fit cleanly inside 1280×800 without scrolling.\n- **Imagery \`${vc.imagery}\` (${vc.photoTreatment})**: no fabricated local photo paths; use uploaded assets, or wrap curated open-license photos below in \`<div data-wd-slot>\` (with footer credit), or use structured spec/visual frame stand-ins:\n${openPhotos.map((p) => `  - ${p.title} (${p.license}): ${p.url}`).join('\n')}\n- **Motion \`${vc.motion}\`**: ${vc.motion === 'none' ? 'keep still (respect reduced-motion anyway)' : 'use pre-compiled --wd-ease-out & --wd-dur-* tokens (transform/opacity/colors only; never transition-all)'}.\n`;

  const realMaterialsSnippet = bp.realBusinessMaterials?.trim()
    ? `\n[User-provided business materials — prefer for homepage + seed]\n${bp.realBusinessMaterials.trim().slice(0, 2000)}\n`
    : '';

  const objectResearchSnippet = objectContextSummary?.trim()
    ? `\n[Linked Object research summary — weave into positioning & copy]\n${objectContextSummary.trim().slice(0, 2000)}\n`
    : '';

  const defaultAspects = ['visual palette & typography', 'hero & section rhythm'];
  const refStep =
    refSites.length > 0
      ? `\n2. **Inspect reference sites**: call \`webdesign_inspect_reference_site\` (or installed \`firecrawl\`) on each URL below; read \`designBrief.actionablePrompt\` + suggested palette/hero/section rhythm; apply without copying trademarks or copyrighted assets:\n${refSites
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
    visualContractBlock,
    realMaterialsSnippet,
    objectResearchSnippet,
    refStep,
    replyLocaleHint,
    moduleList: navSummary || activeModules.map((m) => m.logical || m.name).join(', '),
    visualContract: vc,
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
- **Content vs Skin**: all business copy lives in \`seed/*.json\` (narrative → \`content_block\`); pages only compose via \`site-loader\`. Do NOT hardcode marketing bilingual blobs in \`.astro\`.
- Substantively rewrite all \`seed/*.json\` and visual skin: replace demo brands (PrecisionTech / FlowPulse / Signal & Craft / BenchMark Pick / PulseWire / ClearDocs / CraftCircle / Custom Studio Site, etc.).
- Keep triad in sync: \`enabledModules\` ↔ \`collections.contract.ts\` ↔ \`seed/*.json\` + \`seed.manifest.json\`.
- If seeds/pages violate CMS readiness, \`webdesign_audit_cms_readiness\` will fail.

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
${b.visualContractBlock}${b.visualPromptBlock}${b.extraRules}${b.realMaterialsSnippet}${b.objectResearchSnippet}
[Execution order]
1. Skim \`.agents/skills/site-build-blueprint/SKILL.md\`, \`.agents/skills/astro-frontend-design/SKILL.md\`, and \`.agents/skills/ui-ux-design-system/SKILL.md\` (Floor/Reflex/Finish; ≤5 explore steps).${b.refStep}
${n ? '3' : '2'}. **Rewrite multilingual seed FIRST (write files)**:
   - ${b.seedDirective}
   - Keep \`seed/nav_menu.json\` + \`seed/nav_menu_item.json\` aligned with \`site.config.json\` navigation (same labels/hrefs).
   - Ensure every enabled public_read module has a non-empty \`seed/{logical}.json\` listed in \`seed.manifest.json\`.
${n ? '4' : '3'}. **Skin tokens + Hero-first, then remaining homepage (loader-only copy)**:
   - Update \`src/styles/global.css\` with DaisyUI theme (\`${bp.primaryColor}\` / \`${bp.accentColor}\`) + visualContract fonts/radius/density;
   - Customize Header/Footer for brand + locale switcher;
   - **Ship the hero alone first** (brand hero-level, \`heroLayout: ${b.visualContract.heroLayout}\`, ≤~90 words), then remaining sections;
   - ${b.homepageDirective}
   - Ensure every \`site.config.json\` navigation link has a matching page (zero 404); interior pages read seed via loaders.
${n ? '5' : '4'}. **Gates + report**: run \`npx astro check\`, \`webdesign_audit_ui_quality\` (Floor must pass), \`webdesign_audit_seo_geo\`, \`webdesign_audit_cms_readiness\`. Then list **files you changed**, **reference-site takeaways**, and preview paths.`;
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
${b.visualContractBlock}${b.visualPromptBlock}${b.extraRules}${b.realMaterialsSnippet}${b.objectResearchSnippet}
[Execution order]
1. Read \`.agents/skills/site-build-blueprint/SKILL.md\` and identify deltas vs current \`site.config.json\`, styles, pages, and \`seed/*.json\`.${b.refStep}
${n ? '3' : '2'}. Apply seed/content deltas first (keep modules ↔ contract ↔ seed+manifest in sync); then surgical skin updates (respect visualContract). Homepage copy must stay loader-driven (\`content_block\` / entity loaders).
${n ? '4' : '3'}. Sync \`collections.contract.ts\` / navigation if modules changed; keep zero 404.
${n ? '5' : '4'}. Run \`npx astro check\`, \`webdesign_audit_ui_quality\` (Floor must pass), \`webdesign_audit_seo_geo\`, \`webdesign_audit_cms_readiness\`. Report **only files you changed** and what blueprint deltas drove each change.`;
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
    `\n[Headless studio rules]\n- Do not call tools that wait for human confirmation; implement as a senior web designer/architect.\n- No emoji-as-UI-icons; no references to missing local image paths.\n- Business copy belongs in \`seed/*.json\` (prefer editing seed/CMS fields for marketing text); Astro pages are skin/structure only.\n- Keep enabledModules ↔ collections.contract.ts ↔ seed+manifest in sync.\n- After edits, ensure \`npx astro check\` is clean.\n- Reply to the user in ${locale || "the user's UI language"}; keep code/paths in English.`,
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
