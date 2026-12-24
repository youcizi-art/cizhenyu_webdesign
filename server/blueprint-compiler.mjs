/**
 * 多类型站点蓝图编译器：
 * 1. 持久化 site.blueprint.json（支持 8 大站点类型、12+1 B2B 行业、多参考网站 URL、真实资料包、object 调研项目导入）；
 * 2. 确定性生成 100% 合规的 collections.contract.ts 与 site.config.json（含转化浮窗与埋点槽位）；
 * 3. 同步生成站点专属构建 Skill（.agents/skills/site-build-blueprint/SKILL.md）与可读可微调的首轮构建提示词，透明展示给用户确认。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
import { dealOpenPhotos, searchOpenPhotos } from './photo-library.mjs';
import { buildStylePackDesignBrief, getStylePack } from './style-packs.mjs';
import { buildMaterialsPromptBlock, rebuildContentBrief } from './doc-parse.mjs';
import { syncContractAndModulesFromSeed } from './cms-seed-reconcile.mjs';
import { buildContentModePromptBlock } from './content-mode.mjs';

const SKILL_SYNC_DIRS = [
  join('.dsh', 'skills', 'site-build-blueprint'),
  join('.agents', 'skills', 'site-build-blueprint'),
  join('.opencode', 'skills', 'site-build-blueprint'),
  join('.opencode', 'skill', 'site-build-blueprint'),
  join('.cursor', 'skills', 'site-build-blueprint'),
  join('.claude', 'skills', 'site-build-blueprint'),
];

const CRM_WIDGET_MARK_START = '<!-- cizhenyu-crm-widget -->';
const CRM_WIDGET_MARK_END = '<!-- /cizhenyu-crm-widget -->';
const CRM_WIDGET_BLOCK_RE =
  /<!--\s*cizhenyu-crm-widget\s*-->[\s\S]*?<!--\s*\/cizhenyu-crm-widget\s*-->/g;

/** Official chatonline embed: __CF_IM_HOST__ + style.css + widget.js */
export function buildCrmWidgetHeadSnippet(originRaw) {
  const origin = String(originRaw || '')
    .trim()
    .replace(/\/+$/, '');
  if (!origin) return '';
  const safe = origin.replace(/"/g, '');
  return [
    CRM_WIDGET_MARK_START,
    `<script>window.__CF_IM_HOST__="${safe}";</script>`,
    `<link rel="stylesheet" href="${safe}/style.css" />`,
    `<script src="${safe}/widget.js" data-cf-chat-sdk defer></script>`,
    CRM_WIDGET_MARK_END,
  ].join('\n');
}

export function mergeCrmWidgetCustomHeadScript(existingRaw, originRaw, enabled) {
  const stripped = String(existingRaw || '')
    .replace(CRM_WIDGET_BLOCK_RE, '')
    .trim();
  if (!enabled) return stripped;
  const snippet = buildCrmWidgetHeadSnippet(originRaw);
  if (!snippet) return stripped;
  return stripped ? `${stripped}\n${snippet}` : snippet;
}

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
const VISUAL_HERO = new Set(['auto', 'split', 'centered', 'media-stage', 'fullscreen', 'editorial']);
const VISUAL_IMAGERY = new Set(['photo', 'product', 'geometric', 'mixed']);
const VISUAL_TEXTURE = new Set(['clean', 'hairline-grid', 'technical-dot', 'editorial-grain']);
const VISUAL_VARIANCE = new Set(['structured', 'balanced', 'editorial']);
const VISUAL_PHOTO_TREATMENT = new Set(['natural', 'tinted-subtle', 'duotone']);

const REF_ASPECT_EN_MAP = {
  '视觉配色与排版': 'palette & typography',
  '首屏与栏目结构': 'hero & section rhythm',
  '文案语调与交互': 'copy tone & interaction',
};

function translateRefAspect(aspect) {
  const s = String(aspect || '').trim();
  return REF_ASPECT_EN_MAP[s] || s;
}

/**
 * 规范化并双落盘品牌 Logo：
 * 1) 将 seed/media/logo.ext、public/logo.ext 或 /logo.ext 统一解析为浏览器可直接渲染的 /logo.ext；
 * 2) 若仅存在于 seed/media 下则自动补拷到 public/，防止 Astro 渲染 404；
 * 3) 同步回填 seed/company_info.json 的 logo 字段，确保 Header / Footer 双源不丢 Logo。
 */
function syncAndResolvePublicLogo(siteDir, rawLogoPath) {
  const raw = String(rawLogoPath || '').trim().replace(/\\/g, '/');
  let fileName = '';
  if (raw) {
    const base = raw.split('/').pop() || '';
    if (/^logo\.[a-z0-9]+$/i.test(base)) fileName = base;
  }
  if (!fileName) {
    // 兜底探测磁盘上已落盘的 logo.*
    for (const dir of [join(siteDir, 'public'), join(siteDir, 'seed', 'media')]) {
      if (!existsSync(dir)) continue;
      const found = readdirSync(dir).find((n) => /^logo\.[a-z0-9]+$/i.test(n));
      if (found) {
        fileName = found;
        break;
      }
    }
  }
  if (!fileName) return '';

  const pubPath = join(siteDir, 'public', fileName);
  const seedMediaPath = join(siteDir, 'seed', 'media', fileName);
  if (!existsSync(pubPath) && existsSync(seedMediaPath)) {
    mkdirSync(join(siteDir, 'public'), { recursive: true });
    copyFileSync(seedMediaPath, pubPath);
  }
  if (!existsSync(seedMediaPath) && existsSync(pubPath)) {
    mkdirSync(join(siteDir, 'seed', 'media'), { recursive: true });
    copyFileSync(pubPath, seedMediaPath);
  }

  const publicUrl = `/${fileName}`;

  // 同步写入 seed/company_info.json，防止 Agent 仅读 company.logo 时丢失上传的品牌 Logo
  const companySeedPath = join(siteDir, 'seed', 'company_info.json');
  if (existsSync(companySeedPath)) {
    try {
      const doc = JSON.parse(readFileSync(companySeedPath, 'utf8'));
      const items = Array.isArray(doc?.items) ? doc.items : [];
      let changed = false;
      for (const item of items) {
        const locs = item?.locales && typeof item.locales === 'object' ? item.locales : {};
        for (const loc of Object.values(locs)) {
          if (loc && typeof loc === 'object' && (!loc.logo || String(loc.logo).includes('seed/media/'))) {
            loc.logo = publicUrl;
            changed = true;
          }
        }
      }
      if (changed) writeJsonPretty(companySeedPath, doc);
    } catch {
      // ignore malformed seed
    }
  }

  return publicUrl;
}

/**
 * 按站点类型补齐视觉契约（材质方向，不规定章节顺序与 Banner 形态）。
 * @param {Record<string, unknown>|null|undefined} raw
 * @param {string} siteType
 */
export function normalizeVisualContract(raw, siteType = 'b2b') {
  const t = String(siteType || 'b2b');
  const defaultsByType = {
    b2b: { heroLayout: 'auto', imagery: 'photo', density: 'balanced', motion: 'subtle', fontPairing: 'swiss-technical', surfaceTexture: 'hairline-grid', layoutVariance: 'balanced', photoTreatment: 'tinted-subtle' },
    landing: { heroLayout: 'auto', imagery: 'photo', density: 'airy', motion: 'moderate', fontPairing: 'modern-flagship', surfaceTexture: 'technical-dot', layoutVariance: 'editorial', photoTreatment: 'tinted-subtle' },
    news: { heroLayout: 'editorial', imagery: 'photo', density: 'compact', motion: 'none', fontPairing: 'editorial-serif', surfaceTexture: 'hairline-grid', layoutVariance: 'structured', photoTreatment: 'natural' },
    blog: { heroLayout: 'auto', imagery: 'photo', density: 'airy', motion: 'subtle', fontPairing: 'editorial-serif', surfaceTexture: 'editorial-grain', layoutVariance: 'editorial', photoTreatment: 'tinted-subtle' },
    affiliate: { heroLayout: 'auto', imagery: 'product', density: 'balanced', motion: 'subtle', fontPairing: 'clean-clinical', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    qa: { heroLayout: 'centered', imagery: 'geometric', density: 'balanced', motion: 'none', fontPairing: 'clean-clinical', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    forum: { heroLayout: 'auto', imagery: 'geometric', density: 'compact', motion: 'none', fontPairing: 'modern-flagship', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    custom: { heroLayout: 'auto', imagery: 'mixed', density: 'balanced', motion: 'subtle', fontPairing: 'modern-flagship', surfaceTexture: 'hairline-grid', layoutVariance: 'balanced', photoTreatment: 'tinted-subtle' },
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

/** Hero layout = composition preference (not a second theme, not unconstrained invent). */
function describeHeroPreference(heroLayout) {
  const h = String(heroLayout || 'auto');
  const map = {
    auto: 'choose the strongest fit for the topic among split, centered type, or full-bleed media — keep H1 + one line + primary CTA in the 1280×800 fold',
    'media-stage': 'prefer full-bleed media stage / gallery / video backdrop with restrained type overlay',
    centered: 'prefer centered editorial headline stack with a wide visual frame below',
    editorial: 'prefer magazine-style asymmetric type + image lockup',
    split: 'prefer asymmetric split (e.g. 7/5) text + media',
  };
  return map[h] || map.auto;
}

/** Single site-type homepage rhythm (replaces parallel ui-ux §3 + modern-layout mandatory reads). */
function siteTypeCompositionRhythm(siteTypeId) {
  const id = String(siteTypeId || 'b2b');
  const map = {
    b2b: 'Sticky nav → Hero → trust/metrics → capabilities/products bento → cases or specs → FAQ → closing CTA + structured footer',
    landing: 'Anchor nav → Hero → pain/contrast → feature bento → social proof → offer/pricing → FAQ → lead form CTA',
    news: 'Focus matrix (lead + flash rail) → channel pills → article streams → sticky subscribe/topics',
    blog: 'Quiet publishing hero → featured posts → single-column reading rhythm (prose) → series/tags',
    affiliate: 'Method hero → comparison matrix → product cards (Pros/Cons) → FAQ → sponsored CTAs with rel=sponsored',
    qa: 'Search + ask CTA → question list (answers/accepted) → detail with best-answer highlight + FAQ/GeoAnswer',
    forum: 'Node nav + thread list + compose CTA; member routes noStore; compact high-density chrome',
    custom: 'Follow enabled modules and recipe; keep one clear homepage story arc without inventing CMS fields',
  };
  return map[id] || map.b2b;
}

/** Floor only — hard gates, not a second aesthetic essay. */
function buildFloorRulesBlock() {
  return [
    '## Floor (non-negotiable)',
    '- **Content vs Skin**: business copy only in `seed/*.json` (local) or CMS (live); Astro is structure/visual; load via `site-loader`. **Orthogonal to pipeline**: light never exempts seed/CMS writes — a one-line slogan still goes in seed/CMS, never into `.astro`/component string literals. (Canon: repo `docs/AGENT_CANON.md`.)',
    '- **Seed depth before polish**: rewrite scaffold stubs (`Replace this stub…`, `*-stub-1`) into real copy for **all** configured locales; homepage `content_block.features` needs ≥2 real cards; list entities need non-empty detail `content` (cases: challenge+solution). Title-only sections are a Floor fail.',
    '- **Material deal = tokens only**: accepting compiled `brand-tokens.css` / Composition does **not** mean skip authoring seed. “Do not invent facts” ≠ leave stubs empty.',
    '- **No starter demo brands** (Replace Brand / PrecisionTech / FlowPulse / etc.); purge from seed and chrome before polish.',
    '- **Zero 404 nav**; runtime nav reads `seed/nav_menu_item.json` only (not site.config.navigation).',
    '- **No emoji-as-UI**; use `@lucide/astro`.',
    '- **No scattered hex / neon purple-pink stacks**; consume `brand-tokens.css` / DaisyUI `brand` theme only.',
    '- **No broken images**; use real `seed/media`, `webdesign_search_open_photos` / photo deal + `[data-wd-slot]`, or geometric slots — never invent local image paths.',
    '- **Photo credits**: when using open-license stand-ins, keep one footer `Photo credits:` line or pass `credit` into `WdVisualSlot` — never pass stand-ins off as the client\'s own.',
    '- **Accept the Material deal**: do not re-pick a second palette, font stack, or hero system outside compiled `brand-tokens.css` / Composition.',
    '- **No eyebrow / tracked-uppercase promo chips** as a default chrome habit.',
    '- Affiliate outbound CTAs must use `rel="sponsored nofollow noopener"` when applicable.',
    '- **Enabled modules need live detail routes**: never ship `getStaticPaths(){ return [] }` stub-kill pages for modules that are enabled.',
  ].join('\n');
}

/**
 * Sole aesthetic narrative for the agent (Material is tokens; do not re-list contract fields).
 */
function buildCompositionBlock({
  siteTypeId,
  stylePack = null,
  template = null,
  vc = {},
  variation = null,
  surfaceMode = 'light',
} = {}) {
  const lines = ['## Composition (sole aesthetic brief — follow this, not parallel layout essays)'];
  lines.push(
    '- **Accept the deal**: Material (tokens) + this Composition are already dealt. Build from them — **do not** re-choose palette, fonts, surface, or a competing hero system “by taste”.',
  );
  lines.push(
    `- **Hero preference** (\`${vc.heroLayout || 'auto'}\`): ${describeHeroPreference(vc.heroLayout)}. Media may be photo, gallery, or video **inside this preference**; do **not** invent a second palette or font system.`,
  );
  lines.push(`- **Homepage rhythm** (type \`${siteTypeId}\`): ${siteTypeCompositionRhythm(siteTypeId)}.`);
  if (variation) {
    lines.push(
      `- **Anti-clone cues**: nav \`${variation.navStyle}\` · features \`${variation.featureRhythm}\` · footer \`${variation.footerStyle}\` (seed \`${variation.seedHex}\`).`,
    );
  }
  lines.push(
    `- **Surface posture**: \`${surfaceMode}\` already encoded in tokens — contrast-hero means dark hero anchor + light body when applicable.`,
  );

  const pack = stylePack;
  if (pack?.id === 'custom') {
    lines.push(
      '- **Style pack**: `custom` — composition/mood is agent-authored **within Floor + existing brand-tokens**; do not replace the compiled theme.',
    );
  } else if (pack?.id) {
    lines.push(
      `- **Style pack mood**: \`${pack.id}\` — ${pack.name}: ${pack.tagline}. Inspired by ${pack.inspiredBy}; never copy trademarks.`,
    );
  }
  const hints = Array.isArray(pack?.agentHints) ? pack.agentHints.filter(Boolean) : [];
  if (hints.length) {
    lines.push('- **Mood hints**:');
    for (const h of hints.slice(0, 6)) lines.push(`  - ${h}`);
  }
  const avoid = Array.isArray(pack?.avoid) ? pack.avoid.filter(Boolean) : [];
  if (avoid.length) {
    lines.push('- **Avoid**:');
    for (const h of avoid.slice(0, 6)) lines.push(`  - ${h}`);
  }

  const recipe = String(template?.agentPromptEn || template?.agentDesignPrompt || '').trim();
  if (recipe) {
    lines.push('- **Industry / layout recipe** (structure cues only):');
    lines.push(`  - ${recipe}`);
  } else if (template?.id === 'layout-custom') {
    lines.push(
      `- **Layout recipe**: \`layout-custom\` — invent IA within the homepage rhythm above for type \`${siteTypeId}\`; no fields outside the contract.`,
    );
  }

  lines.push(
    '- **Do not** treat `ui-ux-design-system` or `modern-layout-archetypes` as a second competing brief for this build — those are references; **this Composition + Floor + brand-tokens** win.',
  );
  return lines.join('\n');
}

function buildMaterialVisualBlock(bp, surfaceMode) {
  return [
    '## Material (compiled — consume only)',
    `- Use \`data-theme="brand"\` + \`src/styles/brand-tokens.css\` + \`src/data/design-tokens.json\` (primary \`${bp.primaryColor}\`, accent \`${bp.accentColor}\`, surface \`${surfaceMode}\`).`,
    '- **Do not** re-derive colors/fonts in prose or scatter raw hex. Tokens are the only Material authority — **accept this deal**.',
  ].join('\n');
}

/** @deprecated thin alias */
function formatVisualContractBlock(vc, surfaceMode = 'light', variation = null) {
  return buildCompositionBlock({
    siteTypeId: 'b2b',
    vc,
    variation,
    surfaceMode,
  });
}

function writeJsonPretty(file, value) {
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

/**
 * 从 seed/nav_menu_item.json 读出导航（运行时真源）。返回 [{ key, href, labels }]。
 */
export function readNavItemsFromSeed(siteDir) {
  const file = join(siteDir, 'seed', 'nav_menu_item.json');
  const doc = readJsonSafe(file, null);
  const items = Array.isArray(doc?.items) ? doc.items : [];
  const out = [];
  for (const row of items) {
    const localesMap = row?.locales && typeof row.locales === 'object' ? row.locales : {};
    const labels = {};
    let href = '/';
    let key = '';
    let sort = Number.MAX_SAFE_INTEGER;
    for (const [loc, payload] of Object.entries(localesMap)) {
      if (!payload || typeof payload !== 'object') continue;
      const label = String(payload.label || '').trim();
      if (label) labels[loc] = label;
      const h = String(payload.href || '').trim();
      if (h) href = h;
      if (!key) key = String(payload.menu_key || '').trim();
      const s = Number(payload.sort_order);
      if (Number.isFinite(s) && s < sort) sort = s;
    }
    if (!Object.keys(labels).length) continue;
    if (!key) {
      const lgk = String(row.languageGroupKey || '');
      const m = lgk.match(/nav-item-(.+)$/);
      key = (m && m[1]) || href.replace(/^\//, '') || `nav_${out.length + 1}`;
    }
    out.push({ key, href, labels, _sort: sort === Number.MAX_SAFE_INTEGER ? out.length : sort });
  }
  out.sort((a, b) => a._sort - b._sort);
  return out.map(({ key, href, labels }) => ({ key, href, labels }));
}

/**
 * 将导航写入 CMS seed（nav_menu + nav_menu_item）。真源是 seed，不再回写 site.config.navigation。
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
 * Scaffold missing seed/{logical}.json for enabled public_read modules (agent must rewrite).
 * content_block: hero + features (+ pricing on landing) + cta — enough depth for homepage sections.
 * Avoid copy-lint tripwires (e.g. the CJK token 占位); use explicit Replace… wording only.
 */
function contentBlockStubItems(ns, brand, locales, siteType = 'b2b') {
  const type = String(siteType || 'b2b');
  const featuresBlock = {
    languageGroupKey: `${ns}-block-features`,
    locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
      block_key: 'features',
      title: isZh ? '核心能力' : 'Core Capabilities',
      subtitle: isZh ? '请改写为真实能力矩阵。' : 'Rewrite these capability cards for the offering.',
      extra_json: {
        items: [
          {
            title: isZh ? '能力一' : 'Capability One',
            desc: isZh ? '请改写为真实能力说明。' : 'Replace with a real capability description.',
          },
          {
            title: isZh ? '能力二' : 'Capability Two',
            desc: isZh ? '请改写为真实能力说明。' : 'Replace with a real capability description.',
          },
          {
            title: isZh ? '能力三' : 'Capability Three',
            desc: isZh ? '请改写为真实能力说明。' : 'Replace with a real capability description.',
          },
        ],
      },
      status: 'published',
    })),
  };
  const pricingBlock = {
    languageGroupKey: `${ns}-block-pricing`,
    locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
      block_key: 'pricing',
      title: isZh ? '方案与定价' : 'Plans & pricing',
      subtitle: isZh ? '请改写为真实套餐。' : 'Replace with real plan names and benefits.',
      extra_json: {
        tiers: [
          {
            name: isZh ? '基础版' : 'Starter',
            price: isZh ? '联系询价' : 'Contact us',
            blurb: isZh ? '请改写套餐要点。' : 'Replace with plan highlights.',
          },
          {
            name: isZh ? '专业版' : 'Pro',
            price: isZh ? '联系询价' : 'Contact us',
            blurb: isZh ? '请改写套餐要点。' : 'Replace with plan highlights.',
          },
        ],
      },
      status: 'published',
    })),
  };
  const ctaFor = (titleZh, titleEn, subZh, subEn, labelZh, labelEn, url) => ({
    languageGroupKey: `${ns}-block-cta`,
    locales: buildLocaleFieldMap(locales, (_loc, isZh) => ({
      block_key: 'cta',
      title: isZh ? titleZh : titleEn,
      subtitle: isZh ? subZh : subEn,
      cta_label: isZh ? labelZh : labelEn,
      cta_url: url,
      status: 'published',
    })),
  });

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
      featuresBlock,
      ctaFor(
        '每日简报直达邮箱',
        'Get the daily briefing',
        '深度报道与快讯精选。',
        'Top stories and flash briefs.',
        '立即订阅',
        'Subscribe now',
        '#subscribe',
      ),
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
      featuresBlock,
      ctaFor(
        '不确定怎么选？',
        'Not sure which to pick?',
        '先看编辑精选对比。',
        'Start with our editor shortlist.',
        '打开对比矩阵',
        'Open comparison',
        '/#compare',
      ),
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
      featuresBlock,
      pricingBlock,
      ctaFor(
        '开始试用',
        'Start now',
        '留下联系方式，我们尽快回复。',
        'Leave your details — we respond quickly.',
        '提交意向',
        'Request access',
        '#get-started',
      ),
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
    featuresBlock,
    ctaFor(
      '准备好开始合作了吗？',
      'Ready to get started?',
      '告诉我们您的需求。',
      'Tell us your requirements.',
      '立即询盘',
      'Get a Quote',
      '/contact',
    ),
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
                ? `${brand} 企业简介 stub — 请替换为真实业务描述。`
                : `${brand} company summary stub — replace with real business copy.`,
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

    // Entity stub: ≥1 row with slug/title/summary/content so list+detail are not empty shells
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
                    ? `请将此 ${logical} stub 替换为真实业务摘要。`
                    : `Replace this ${logical} stub with a real business summary.`,
                  content: isZh
                    ? `<p>请将此 ${logical} 正文 stub 替换为完整业务内容（详情页所需）。</p>`
                    : `<p>Replace this ${logical} body stub with full business content required on the detail page.</p>`,
                  ...(logical === 'case_study'
                    ? {
                        challenge: isZh
                          ? '请改写客户挑战。'
                          : 'Replace with the customer challenge.',
                        solution: isZh
                          ? '请改写解决方案。'
                          : 'Replace with the solution narrative.',
                        result: isZh ? '请改写结果与收益。' : 'Replace with outcomes and results.',
                      }
                    : {}),
                  ...(logical === 'article'
                    ? {
                        author: brand,
                        published_at: new Date().toISOString().slice(0, 10),
                      }
                    : {}),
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
/** camelCase import binder: case_study → caseStudySeed */
function logicalToSeedImportBinder(logical) {
  const parts = String(logical || '')
    .trim()
    .split('_')
    .filter(Boolean);
  if (!parts.length) return 'seedDoc';
  const camel = parts
    .map((p, i) => (i === 0 ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join('');
  return `${camel}Seed`;
}

/**
 * Keep src/core/cms/seed-registry.ts in sync with seed/*.json on disk.
 * Missing registry entries cause mock transport to return emptyList (list-without-detail).
 */
export function syncSeedRegistryFromModules(siteDir, activeModules = []) {
  const regPath = join(siteDir, 'src', 'core', 'cms', 'seed-registry.ts');
  if (!existsSync(regPath)) {
    return { ok: false, reason: 'missing-registry', added: [] };
  }
  const seedDir = join(siteDir, 'seed');
  const logicals = new Set();
  const consider = (logical) => {
    const key = String(logical || '').trim();
    if (!key || key === 'nav_menu') return;
    if (!existsSync(join(seedDir, `${key}.json`))) return;
    logicals.add(key);
  };
  for (const m of Array.isArray(activeModules) ? activeModules : []) {
    if (!m || m.isFeatureOnly || m.apiMode === 'submit_only') continue;
    consider(m.logical || m.id);
  }
  try {
    for (const name of readdirSync(seedDir)) {
      if (!name.endsWith('.json') || name === 'seed.manifest.json') continue;
      consider(name.replace(/\.json$/, ''));
    }
  } catch {
    // ignore
  }
  // Prefer stable order: company / content_block / nav first, then alpha
  const priority = ['company_info', 'content_block', 'page', 'nav_menu_item'];
  const ordered = [...logicals].sort((a, b) => {
    const ia = priority.indexOf(a);
    const ib = priority.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a.localeCompare(b);
  });
  if (!ordered.length) {
    return { ok: true, added: [], logicals: [] };
  }

  const prev = readFileSync(regPath, 'utf8');
  const prevKeys = new Set();
  for (const m of prev.matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)) {
    prevKeys.add(m[1]);
  }
  const added = ordered.filter((k) => !prevKeys.has(k));

  const importLines = ordered.map((logical) => {
    const binder = logicalToSeedImportBinder(logical);
    return `import ${binder} from '@seed/${logical}.json';`;
  });
  const registryLines = ordered.map((logical) => {
    const binder = logicalToSeedImportBinder(logical);
    return `  ${logical}: ${binder} as unknown as SeedDocument,`;
  });

  const next = `/**
 * Local seed document registry (by logical name). Used by seed-transport only.
 * Regenerated by blueprint materialize (syncSeedRegistryFromModules).
 */
${importLines.join('\n')}

export type SeedEntry = {
  languageGroupKey: string;
  locales: Record<string, Record<string, unknown>>;
};

export type SeedDocument = {
  collectionSlug: string;
  items: SeedEntry[];
};

const REGISTRY: Record<string, SeedDocument> = {
${registryLines.join('\n')}
};

/** Resolve \`{ns}_{logical}\` or bare \`logical\` → registry document */
export function getSeedDocument(slugOrLogical: string): SeedDocument | null {
  const raw = String(slugOrLogical || '').trim();
  if (!raw) return null;
  if (REGISTRY[raw]) return REGISTRY[raw];
  const parts = raw.split('_');
  for (let i = 1; i < parts.length; i++) {
    const candidate = parts.slice(i).join('_');
    if (REGISTRY[candidate]) return REGISTRY[candidate];
  }
  return null;
}
`;
  writeFileSync(regPath, next, 'utf8');
  return { ok: true, added, logicals: ordered };
}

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
    daisyTheme: siteCfg.theme || preset?.defaultTheme || tplDefaults.daisyTheme || 'brand',
    visualContract: normalizeVisualContract(siteCfg.brand?.visualContract || tplDefaults.visualContract, siteType.id),
    locales: defaultLocales,
    defaultLocale: siteCfg.defaultLocale || tplDefaults.defaultLocale || defaultLocales[0] || 'en-US',
    routingMode: siteCfg.routingMode || tplDefaults.routingMode || 'prefix_except_default',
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
    contentSourceMode: 'agent',
    materialDocs: [],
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
    contentSourceMode: existing.contentSourceMode === 'materials' ? 'materials' : 'agent',
    materialDocs: Array.isArray(existing.materialDocs) ? existing.materialDocs : [],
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
    contentSourceMode:
      patch.contentSourceMode === 'materials' || patch.contentSourceMode === 'agent'
        ? patch.contentSourceMode
        : current.contentSourceMode === 'materials'
          ? 'materials'
          : 'agent',
    materialDocs: Array.isArray(patch.materialDocs) ? patch.materialDocs : current.materialDocs || [],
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
  { objectContextSummary = '', crmOrigin = '', crmSiteId = '', publishMode = '' } = {},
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
  // 导航真源 = seed/nav_menu_item；仅追加缺失模块项，避免 rematerialize 冲掉已定稿导航
  let navItems = readNavItemsFromSeed(siteDir);
  if (!navItems.length && Array.isArray(existingCfg.navigation) && existingCfg.navigation.length) {
    // 一次性从旧 site.config.navigation 迁入（随后不再写回 config）
    navItems = existingCfg.navigation.map((n) => ({
      key: String(n?.key || '').trim() || 'nav',
      href: String(n?.href || '/').trim() || '/',
      labels: n?.labels && typeof n.labels === 'object' ? n.labels : { 'en-US': String(n?.key || 'Nav') },
    }));
  }
  if (!navItems.length) {
    navItems = [{ key: 'home', href: '/', labels: { 'en-US': 'Home', 'zh-CN': '首页' } }];
  }
  if (bp.siteType !== 'landing') {
    for (const mod of activeModules) {
      if (mod.navItem && !navItems.some((n) => n.key === mod.navItem.key)) {
        navItems.push(mod.navItem);
      }
    }
  }
  const deployTarget = resolveDefaultDeployTarget(
    bp.siteType,
    bp.deployTarget,
    publishMode || bp.publishMode || '',
  );
  const stylePack = getStylePack(bp.stylePackId);
  const vc = normalizeVisualContract(bp.visualContract, bp.siteType);
  // 2.0 确定性编译 OKLCH 视觉系统（brand-tokens.css + design-tokens.json + global.css 挂载）
  const visualCompiled = compileVisualSystemIntoSite(siteDir, bp, vc);
  // 2.1 规范化并双落盘 Logo（/logo.<ext> 同时写入 site.config.json 与 seed/company_info.json）
  const publicLogoUrl = syncAndResolvePublicLogo(siteDir, bp.logoPath || existingCfg.brand?.logo || '');

  const resolvedCrmOrigin = String(crmOrigin || existingCfg.crmWidget?.origin || '')
    .trim()
    .replace(/\/+$/, '');
  const resolvedCrmSiteId = String(crmSiteId || existingCfg.crmWidget?.siteId || '')
    .trim();
  const crmWidgetEnabled = Boolean(bp.enableCrmWidget);
  // CRM 与 conversionDock 同模式：只写 site.config.crmWidget，由布局 CrmChatWidget 注入；
  // 同时从 customHeadScript 剥离历史 CRM 块，避免重复加载。
  const customHeadScript = mergeCrmWidgetCustomHeadScript(
    existingCfg.customHeadScript,
    resolvedCrmOrigin,
    false,
  );

  const nextSiteCfg = {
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
    routingMode: bp.routingMode || existingCfg.routingMode || 'prefix_except_default',
    enabledModules: bp.selectedModules,
    brand: {
      ...(existingCfg.brand || {}),
      primaryColor: bp.primaryColor,
      accentColor: bp.accentColor,
      surfaceMode: visualCompiled.surfaceMode,
      tagline: bp.slogan || existingCfg.brand?.tagline || '',
      logo: publicLogoUrl,
      googleFontsUrl: visualCompiled.fontPairing.googleFontsUrl || '',
      visualContract: vc,
      ...(bp.stylePackId ? { stylePackId: bp.stylePackId } : {}),
    },
    analytics: bp.analytics,
    crmWidget: {
      enabled: crmWidgetEnabled,
      origin: resolvedCrmOrigin,
      ...(resolvedCrmSiteId ? { siteId: resolvedCrmSiteId } : {}),
    },
    customHeadScript,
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
  };
  delete nextSiteCfg.navigation;
  writeJsonPretty(siteCfgPath, nextSiteCfg);

  // 2.5 导航写入 seed（唯一真源；不再写 site.config.navigation）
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
  // 若刚刚脚手架生成了新的 company_info.json，再次确保已上传的 Logo 写入其中
  if (publicLogoUrl) {
    syncAndResolvePublicLogo(siteDir, publicLogoUrl);
  }
  syncSeedManifestFromModules(siteDir, activeModules, bp.locales || ['en-US']);
  syncSeedRegistryFromModules(siteDir, activeModules);

  // 2.7 Generic: any seed/*.json not in selected modules → merge into contract + enabledModules
  // (covers Agent-invented collections on every site, not a single customer case)
  syncContractAndModulesFromSeed(siteDir, contractList);
  // Re-sync registry after reconcile may have added seed files / modules
  syncSeedRegistryFromModules(siteDir, activeModules);

  // 4. Generate concise, English-only site-specific SKILL.md (user topic/materials kept verbatim)
  const industry = getIndustryPreset(bp.industryId);
  const isUpdateBuild = Boolean(bp.hasBuiltOnce);
  const industryLabel =
    bp.siteType === 'b2b'
      ? bp.industryId === 'custom' && bp.customIndustryName?.trim()
        ? `custom (${bp.customIndustryName.trim()})`
        : `${industry.id}`
      : `${siteTypeSpec.id}`;
  const template = findVisualRecipeById(bp.templateId);
  const hasMemberFeature = selectedSet.has('member_auth');

  const moduleLines = activeModules
    .map((m) => {
      const model = m.isFeatureOnly
        ? 'feature-only'
        : `collection \`${ns}_${m.logical}\``;
      const firstHint = String(m.routeHint || '').split('·')[0].trim();
      const route = firstHint.startsWith('/') ? ` · route \`${firstHint}\`` : m.navItem?.href ? ` · route \`${m.navItem.href}\`` : '';
      return `- \`${m.logical || m.id}\` (${model})${route}`;
    })
    .join('\n');

  const refSites = (bp.referenceSites || []).filter((r) => r && String(r.url || '').trim());
  const defaultAspects = ['palette & typography', 'hero & section rhythm'];
  const refLines =
    refSites.length > 0
      ? refSites
          .map(
            (r, i) =>
              `${i + 1}. \`${String(r.url).trim()}\` (focus: ${(r.aspects || defaultAspects).map(translateRefAspect).join(', ')})`,
          )
          .join('\n')
      : 'None. Follow Material (`brand-tokens.css`) + Composition + Floor in this skill.';

  const materialDocs = Array.isArray(bp.materialDocs) ? bp.materialDocs : [];
  const hasMaterials =
    bp.contentSourceMode === 'materials' ||
    Boolean(bp.realBusinessMaterials?.trim()) ||
    materialDocs.some((d) => d && d.status !== 'error');
  let briefExcerpt = '';
  if (hasMaterials) {
    try {
      const brief = rebuildContentBrief(siteDir, materialDocs, bp.realBusinessMaterials || '');
      if (existsSync(brief.absPath)) {
        briefExcerpt = readFileSync(brief.absPath, 'utf8');
      }
    } catch {
      briefExcerpt = String(bp.realBusinessMaterials || '').trim();
    }
  }
  const realMaterialsBlock = buildMaterialsPromptBlock({
    contentSourceMode: hasMaterials ? bp.contentSourceMode || 'materials' : 'agent',
    pasteMaterials: bp.realBusinessMaterials || '',
    briefRelPath: '.webdesign/content-brief.md',
    briefExcerpt,
    materialDocs,
  });

  const objectResearchBlock = objectContextSummary?.trim()
    ? `\n## 6. Linked Object research (positioning & buyer persona)\n${objectContextSummary.trim().slice(0, 7500)}\n`
    : '';

  const skillModeLine = isUpdateBuild
    ? 'Incremental update blueprint. Apply deltas only; preserve unrelated user edits.'
    : 'Initial commercial site blueprint. Read before coding.';

  const photoDeal = dealOpenPhotos({
    industryId: bp.industryId,
    siteType: bp.siteType,
    query: bp.topic,
    limit: 4,
  });
  const openPhotos = photoDeal.photos?.length
    ? photoDeal.photos
    : searchOpenPhotos({ industryId: bp.industryId, siteType: bp.siteType, query: bp.topic, limit: 3 });
  const photoCreditsLine = photoDeal.creditsLine || '';

  const skillMd = `---
name: site-build-blueprint
description: Concise blueprint for "${bp.displayName || siteKey}" (${siteTypeSpec.id}). Material tokens + sole Composition + Floor; modules and gates.
---

# ${bp.displayName || siteKey} — Site Build Blueprint

> ${skillModeLine}
> Reply to the user in their UI language. Keep code, paths, identifiers, and this skill in English.

## 1. Identity & Hard Assets
- **Site key / namespace**: \`${siteKey}\` (\`${ns}_*\`) · **Type**: \`${bp.siteType}\` · **Industry**: \`${industryLabel}\`
- **Topic**: ${bp.topic || '(see active build prompt)'}
- **Brand Logo**: ${publicLogoUrl ? `**REQUIRED ASSET** \`${publicLogoUrl}\` (already saved in \`public${publicLogoUrl}\`, \`site.config.json -> brand.logo\`, and \`seed/company_info.json\`). Render in Header & Footer; **NEVER drop or replace with text-only logo**.` : 'Not uploaded — use clean brand typography + `@lucide/astro` mark.'}
- **Locales**: \`${bp.locales.join(', ')}\` (default \`${bp.defaultLocale}\`)
- **Contact**: email \`${bp.contactEmail || 'none'}\` · WhatsApp \`${bp.whatsapp || 'none'}\` · CRM widget: ${bp.enableCrmWidget ? `enabled (${resolvedCrmOrigin || crmOrigin || 'pending-origin'})` : 'disabled'}
${hasMemberFeature ? '- **Auth / Cache**: member routes must set `noStore={true}` and respect `middleware.ts` bypass.' : ''}

## 2. Visual authority (Material → Composition → Floor)
${buildMaterialVisualBlock(bp, visualCompiled.surfaceMode)}

${buildCompositionBlock({
  siteTypeId: bp.siteType || siteTypeSpec.id,
  stylePack,
  template,
  vc,
  variation: visualCompiled.variation,
  surfaceMode: visualCompiled.surfaceMode,
})}

${buildFloorRulesBlock()}

## 3. Enabled Modules & Contract (${activeModules.length})
Written to \`src/data/contracts/collections.contract.ts\`. Never invent fields outside the contract:
${moduleLines}

## 4. Reference Sites & Photo Deal
${refLines}
${refSites.length > 0 ? '\n> Call `webdesign_inspect_reference_site` (or `firecrawl`) before coding. Never copy trademarks or copyrighted assets.' : ''}
- **Photo deal** (accept these stand-ins when client photos are absent; call \`webdesign_search_open_photos\` with \`deal=true\` to refresh). Prefer client \`seed/media\` first. Use \`WdVisualSlot\` / \`[data-wd-slot]\`; never invent local paths; never claim stand-ins are the client's own room/staff/product.
${openPhotos.map((p) => `  - \`${p.id}\` · \`${p.title}\` (${p.license}): ${p.url} — credit: \`${p.credit}\``).join('\n')}
${photoCreditsLine ? `- **Footer credits line** (paste once): \`${photoCreditsLine}\`` : ''}
- **Delivery gates**: for **full** / pre-ship — \`npx astro check\`, \`webdesign_audit_ui_quality\` with \`includeRender=true\` when preview URL is available (fix Floor fails ≤2 rounds), \`webdesign_audit_seo_geo\`, \`webdesign_audit_cms_readiness\`. **Light** turns skip this **gate suite** only — Content vs Skin / seed|CMS write path still always applies (see \`content-data-path\`).
${realMaterialsBlock}${objectResearchBlock}`;

  const designBriefMd = stylePack
    ? buildStylePackDesignBrief(stylePack, {
        primaryColor: bp.primaryColor,
        accentColor: bp.accentColor,
        surfaceMode: visualCompiled.surfaceMode,
        visualContract: vc,
      })
    : '';

  for (const rel of SKILL_SYNC_DIRS) {
    const destDir = join(siteDir, rel);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(join(destDir, 'SKILL.md'), skillMd, 'utf8');
    if (designBriefMd) {
      writeFileSync(join(destDir, 'DESIGN.md'), designBriefMd, 'utf8');
    }
  }
  if (designBriefMd) {
    const dataDir = join(siteDir, 'src', 'data');
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(dataDir, 'design-brief.md'), designBriefMd, 'utf8');
  }

  // 5. Build concise, high-signal English prompt (details live in SKILL.md to avoid context bloat)
  const initialPrompt = isUpdateBuild
    ? buildUpdateBuildPrompt(siteKey, bp, siteTypeSpec, activeModules, refSites, tplManifest, {
        template,
        objectContextSummary,
        publicLogoUrl,
        stylePack,
        variation: visualCompiled.variation,
      })
    : buildInitialBuildPrompt(siteKey, bp, siteTypeSpec, activeModules, refSites, tplManifest, {
        template,
        objectContextSummary,
        publicLogoUrl,
        stylePack,
        variation: visualCompiled.variation,
      });

  return {
    blueprint: bp,
    contractCount: contractList.length,
    skillPath: '.agents/skills/site-build-blueprint/SKILL.md',
    skillMarkdown: skillMd,
    designBriefMarkdown: designBriefMd || '',
    stylePackId: stylePack?.id || '',
    initialPrompt,
    buildMode: isUpdateBuild ? 'update' : 'initial',
  };
}

function sharedPromptBlocks(bp, siteTypeSpec, activeModules, refSites, tplManifest, extra) {
  const { template = null, publicLogoUrl = '', stylePack = null } = extra;
  const navSummary = activeModules
    .filter((m) => m.navItem)
    .map((m) => `${m.logical || m.name} (\`${m.navItem.href}\`)`)
    .join(', ');

  const vc = normalizeVisualContract(bp.visualContract, bp.siteType || siteTypeSpec.id);
  const resolvedLogo =
    publicLogoUrl ||
    (bp.logoPath ? `/${String(bp.logoPath).replace(/\\/g, '/').split('/').pop()}` : '');
  const refLine =
    refSites.length > 0
      ? `\n- **Reference URLs**: inspect with \`webdesign_inspect_reference_site\` first: ${refSites
          .map((r) => `${r.url} (${(r.aspects || []).map(translateRefAspect).join(', ') || 'visual & layout'})`)
          .join(' ; ')}`
      : '';
  const pack = stylePack || getStylePack(bp.stylePackId);
  const compositionSummary = buildCompositionBlock({
    siteTypeId: bp.siteType || siteTypeSpec.id,
    stylePack: pack,
    template,
    vc,
    variation: extra.variation || null,
    surfaceMode: bp.surfaceMode || 'light',
  });

  return {
    navSummary,
    moduleList: navSummary || activeModules.map((m) => m.logical || m.name).join(', '),
    visualContract: vc,
    resolvedLogo,
    refLine,
    compositionSummary,
    pack,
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
  const resolvedDeployTarget = resolveDefaultDeployTarget(
    siteTypeSpec.id || bp.siteType,
    bp.deployTarget || siteTypeSpec.defaultDeployTarget || '',
    bp.publishMode || '',
  );
  const deployMode =
    resolvedDeployTarget === 'workers_static_assets'
      ? 'workers_static_assets (SSR; forum/qa stay workers even under publishMode=static)'
      : 'pages (static SSG; no dist/server/entry.mjs)';

  return `Build the first commercial site for "${bp.displayName || siteKey}" (type: \`${siteTypeSpec.id}\`, dir: \`${siteKey}\`).
Reply in the user's UI language; keep all code, paths, and identifiers in English.

[AUTHORITY]
1. **Material**: consume pre-compiled \`src/styles/brand-tokens.css\` + \`data-theme="brand"\` (do not invent a second palette/font).
2. **Composition + Floor** (sole aesthetic brief — also in SKILL.md):
${b.compositionSummary}

3. Do **not** open \`ui-ux-design-system\` or \`modern-layout-archetypes\` as competing specs unless a Floor check fails and you need a clarifier.

[HARD REQUIREMENTS]
- **Topic**: ${bp.topic || 'Build a commercial website matching the blueprint'}
- **Brand Logo**: ${b.resolvedLogo ? `**MUST PRESERVE** \`${b.resolvedLogo}\` — already in \`public${b.resolvedLogo}\`, \`site.config.json -> brand.logo\`, and \`seed/company_info.json\`. Render in Header & Footer; never text-only.` : 'No logo uploaded — crisp wordmark + `@lucide/astro` mark.'}
- **Content vs Skin**: rewrite all demo/scaffold \`seed/*.json\` for locales \`${bp.locales.join(', ')}\` (default \`${bp.defaultLocale}\`, English-first unless CMS says otherwise); pages load via \`site-loader\`; keep modules ↔ contract ↔ seed (+ manifest) ↔ \`seed-registry\` in sync.
- **Ship-ready seed depth (before Composition polish)**: no title-only homepage modules; \`content_block.features\` ≥2 real cards; each enabled list entity has real detail \`content\` (and working \`[slug]\` routes — never leave stub-kill \`return []\` for enabled modules). Visual-only passes must not leave Replace-stub residue.
- **Copy source**: ${
    bp.contentSourceMode === 'materials' || (Array.isArray(bp.materialDocs) && bp.materialDocs.length)
      ? '**materials-first** — read `.webdesign/content-brief.md` and SKILL materials section; do not invent conflicting facts.'
      : 'agent-authored from topic (default); still respect SKILL materials if present.'
  }
- **Routes & Deploy**: Zero-404 nav (${b.moduleList}) · deploy \`${deployMode}\`.${b.refLine}

[EXECUTION STEPS]
1. **Rewrite enabled multilingual \`seed/*.json\` first** (purge demo brands + scaffold stubs; keep uploaded \`company_info.logo\`; align nav seeds; register any new logical in \`seed-registry.ts\`${
    bp.contentSourceMode === 'materials' || (Array.isArray(bp.materialDocs) && bp.materialDocs.length)
      ? '; ground copy in `.webdesign/content-brief.md`'
      : ''
  }). Do not start visual polish while stubs remain.
2. Full site structure from this blueprint: follow SKILL Composition for structure/mood; Floor for hard gates; tokens for paint.
3. Build Header/Footer (logo), Hero per Composition hero preference, then remaining pages with \`brand-tokens.css\` + \`site-loader\`. Accept the SKILL photo deal (or \`webdesign_search_open_photos\` deal=true) + \`WdVisualSlot\` / \`[data-wd-slot]\` when photos are absent; paste the footer credits line once.
4. Run delivery gates: \`npx astro check\`, \`webdesign_audit_ui_quality\` with \`includeRender=true\` when preview is up (geometry Floor: equal edges / edge-text / fold / collide), \`webdesign_audit_seo_geo\`, \`webdesign_audit_cms_readiness\` (must pass seed depth / stub residue / enabled detail routes). Fix Floor failures (≤2 rounds); summarize changed files and preview paths.`;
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

  return `INCREMENTAL UPDATE for "${bp.displayName || siteKey}" (type: \`${siteTypeSpec.id}\`, dir: \`${siteKey}\`).
Reply in the user's UI language; keep code/paths in English. Do NOT rebuild from scratch — apply blueprint deltas surgically and preserve unrelated user edits.

[AUTHORITY]
- Material: \`brand-tokens.css\` / \`data-theme="brand"\` (re-compiled if colors changed).
- Composition + Floor: \`.agents/skills/site-build-blueprint/SKILL.md\` — sole aesthetic brief; do not reopen competing layout essays.

[UPDATED DELTA SUMMARY]
- **Topic**: ${bp.topic || '(unchanged)'}
- **Brand Logo**: ${b.resolvedLogo ? `**MUST PRESERVE** \`${b.resolvedLogo}\` in Header/Footer & \`seed/company_info.json\`.` : '(unchanged)'}
- **Locales & Nav**: \`${bp.locales.join(', ')}\` · ${b.moduleList}${b.refLine}

[EXECUTION STEPS]
1. Read site-build-blueprint SKILL (Material / Composition / Floor) and diff against current seed/styles/pages.
2. Apply only needed seed/layout deltas; keep modules ↔ contract ↔ seed in sync; zero 404.
3. If this turn is a broad blueprint update (full), run delivery gates and fix Floor failures. If the user only asked for a narrow delta, stay light. Report only changed files.`;
}

/**
 * Normalize pipeline mode from API/UI. Default is always `auto`.
 * @param {unknown} raw
 * @returns {'auto'|'full'|'light'}
 */
export function normalizePipelineMode(raw) {
  const m = String(raw || '')
    .trim()
    .toLowerCase();
  if (m === 'full' || m === 'light' || m === 'auto') return m;
  return 'auto';
}

function buildPipelineContractBlock(pipelineMode) {
  if (pipelineMode === 'full') {
    return `\n[PIPELINE: full | FORCED by user]
Execute the full delivery pipeline this turn. You may read needed skills, edit broadly, and run \`npx astro check\` plus \`webdesign_audit_*\`. When a preview URL is available, run \`webdesign_audit_ui_quality\` with \`includeRender=true\` and fix Floor failures (≤2 rounds). Do not downgrade to a light no-gate pass.`;
  }
  if (pipelineMode === 'light') {
    return `\n[PIPELINE: light | FORCED by user]
Execute only the light pipeline: small scope, finish and stop. Do **not** run the full delivery gate suite (\`npx astro check\`, \`webdesign_audit_*\`, browser render audit) or force whole-site seed depth. If THIS turn's user text explicitly names one check, you may run that single check once — do not escalate into a full ship ritual. **Data path is unchanged**: any business copy/entity edit still goes to \`seed/**\` (local) or CMS (live); pages/components only bind loader fields — never paste marketing copy into \`.astro\`/TSX to "save time". **Depth debt is not light's job**: if seeds still have Replace-stub / demo brands / title-only modules / dead \`[slug]\` routes, say so briefly and ask the user to force \`full\` (or escalate yourself only when this turn was misclassified). If nothing needs changing, confirm briefly and end.`;
  }
  return `\n[PIPELINE: auto]
1) From the user message (and pick/attachments), choose pipeline \`full\` or \`light\`.
2) State your choice in one short line, then execute that pipeline only.
3) Prefer \`light\` for localized style/single-component edits, picked-element tweaks, small copy updates, and "is it fixed?" / confirm-only questions — change what is needed (or confirm) and stop; do NOT habitually run delivery gates. **If the turn edits business copy, still write seed/CMS** (Content vs Skin is orthogonal to light/full).
4) **Must choose \`full\`** when seeds still contain Replace-stub / starter demo brands (PrecisionTech / FlowPulse / etc.) / title-only homepage modules / enabled modules with stub-kill detail routes — light is forbidden while that debt remains.
5) Prefer \`full\` for first/rebuild-from-blueprint, site-wide structural or theme overhauls, explicit gate/audit asks, or CMS/deploy delivery.
6) On \`full\` with a live preview URL, run \`includeRender=true\` and fix geometry Floor fails (≤2 rounds). Skip render only when preview is down or the turn is light.
7) When the request is already satisfied with no further edits, end immediately.`;
}

/**
 * Wrap a user chat turn with pipeline contract, pick-context, attachments (English).
 * User message text is preserved as-is. Default pipelineMode is `auto`.
 */
export function wrapUserTurnPrompt({
  siteKey,
  userMessage,
  activePreviewPath = '',
  pickedElement = null,
  attachments = [],
  replyLocale = '',
  pipelineMode = 'auto',
  dataSource = 'mock',
}) {
  const parts = [String(userMessage || '').trim()];
  const locale = String(replyLocale || '').trim();
  const mode = normalizePipelineMode(pipelineMode);
  const isLive = String(dataSource || '').trim() === 'cms';

  if (pickedElement && (pickedElement.sourceFile || pickedElement.tag)) {
    const loc = pickedElement.sourceFile
      ? `${pickedElement.sourceFile}${pickedElement.sourceLoc ? `:${pickedElement.sourceLoc}` : ''}`
      : `page ${pickedElement.pathname || activePreviewPath}`;
    const localeLine = pickedElement.locale ? `\n- UI locale: \`${pickedElement.locale}\`` : '';
    const pickWriteHint = isLive
      ? 'Copy edits: update the matching CMS/Payload field (follow content mode). Layout/style: Astro skin only.'
      : 'Copy edits: update the matching seed JSON field (all locales). Layout/style: Astro skin only.';
    parts.push(
      `\n[Picked element]\n- Location: \`${loc}\`\n- Tag: \`<${pickedElement.tag || 'element'}>\`${localeLine}\n- Page: \`${pickedElement.pathname || activePreviewPath || '/'}\`\n- Text: "${pickedElement.text || ''}"\n${pickWriteHint} Never overwrite picked business text only inside the \`.astro\`/component literal. Do not invent trademarks. Small pick edits usually use the light pipeline (gates optional; seed/CMS write still required for copy).`,
    );
  } else if (activePreviewPath) {
    parts.push(`\n(Current preview route: \`${activePreviewPath}\`)`);
  }

  if (attachments.length > 0) {
    parts.push(
      `\n[Attachments]\n${attachments.map((a) => `- \`${a.relPath}\` (${a.name})`).join('\n')}`,
    );
  }

  parts.push(buildPipelineContractBlock(mode));

  // 延迟导入避免与 content-mode ↔ site-manager 循环
  const contentWriteHint = isLive
    ? 'In live mode, business copy goes to CMS (cmsmcp) unless user asks for seed/dual-write.'
    : 'In local mode, business copy belongs in `seed/*.json` unless user asks for live/dual-write.';

  parts.push(
    `\n[Headless studio rules]\n- Do not call tools that wait for human confirmation; implement as a senior web designer/architect.\n- No emoji-as-UI-icons; no references to missing local image paths.\n- ${contentWriteHint} Astro pages are skin/structure only — **pipeline light/full never changes this**.\n- Keep enabledModules ↔ collections.contract.ts ↔ seed+manifest in sync.\n- Follow the [PIPELINE] block for gates and depth only; Content vs Skin is always on (see skill \`content-data-path\`).\n- Reply to the user in ${locale || "the user's UI language"}; keep code/paths in English.`,
  );

  parts.push(buildContentModePromptBlock(isLive ? 'live' : 'local'));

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
