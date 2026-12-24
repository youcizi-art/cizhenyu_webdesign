/**
 * 确定性 UI 审美体检器、零 Key 参考站点结构/色板提取器、以及上线前假数据排雷扫描器。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractCollectionsFromContractTs } from './site-manager.mjs';
import { listSeedCollectionDocs } from './cms-seed-reconcile.mjs';
import { readTemplateManifest } from './template-registry.mjs';
import { runBrowserRenderAudit } from './render-audit.mjs';
import { auditStylePackConformance, suggestStylePackFromSignals } from './style-packs.mjs';
import { copyLintChecks } from './copy-lint.mjs';

function walkFiles(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name.startsWith('.')) continue;
    const full = join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(full);
  }
  return out;
}

/**
 * UI 门禁分档（借鉴 Hallmark Floor/Reflex/Finish，自研实现）：
 * - floor：不可豁免，失败则 allPassed=false（上线/首轮构建硬门禁）
 * - reflex：模型默认陋习；失败计入 score，但不单独否决 allPassed（可在蓝图/报告中说明豁免）
 * - finish：工艺加分项，从不挡上线
 */
function summarizeUiTiers(checks) {
  const by = { floor: [], reflex: [], finish: [] };
  for (const c of checks) {
    const t = c.tier === 'reflex' || c.tier === 'finish' ? c.tier : 'floor';
    by[t].push(c);
  }
  const pack = (list) => {
    const passed = list.filter((c) => c.ok).length;
    return {
      passed,
      total: list.length,
      allPassed: list.length === 0 || passed === list.length,
      failed: list.filter((c) => !c.ok).map((c) => c.id),
    };
  };
  return { floor: pack(by.floor), reflex: pack(by.reflex), finish: pack(by.finish) };
}

/**
 * 1. UI 审美与反“AI 廉价味”确定性静态体检器（供 MCP `webdesign_audit_ui_quality` 调用）。
 * allPassed 仅要求 Floor 全过；score 综合 Floor+Reflex（Finish 不拉分）。
 */
export function auditSiteUiQuality(siteDir, siteKey) {
  const pageFiles = walkFiles(join(siteDir, 'src'), ['.astro', '.tsx']);
  const styleFiles = walkFiles(join(siteDir, 'src'), ['.css']);
  const scanFiles = [...pageFiles, ...styleFiles];
  const checks = [];
  const push = (id, ok, title, detail, tier = 'floor') =>
    checks.push({ id, ok: Boolean(ok), title, detail, tier });

  // 1) 反 Emoji 图标检查
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const emojiHits = [];
  // 2) 反紫粉霓虹俗套渐变检查
  const neonRe = /from-(?:purple|fuchsia|pink)-[4567]00[\s\S]{0,60}to-(?:pink|purple|blue|cyan)-[4567]00/i;
  const neonHits = [];
  // 3) 响应式断点覆盖检查
  let responsiveCount = 0;
  // 4) 本地图片引用存在性检查（消灭裂图）
  const brokenImages = [];
  const imgSrcRe = /<img[^>]+src=["'](\/[^"'?#]+)["']/gi;
  // Floor / Reflex 增补
  const transitionAllHits = [];
  const eyebrowHits = [];
  const trackedCapsHits = [];
  const coloredWordHits = [];
  const cardInCardHits = [];
  let focusVisibleCount = 0;
  let reducedMotionCount = 0;

  const eyebrowRe =
    /(?:class(?:Name)?=["'][^"']*(?:text-\[10px\]|text-xs)[^"']*(?:tracking-\[?0?\.\d+em\]|tracking-widest|tracking-wider)[^"']*uppercase|class(?:Name)?=["'][^"']*uppercase[^"']*(?:tracking-\[?0?\.\d+em\]|tracking-widest|tracking-wider)[^"']*(?:text-\[10px\]|text-xs))/i;
  const trackedCapsRe =
    /class(?:Name)?=["'][^"']*\b(?:tracking-widest|tracking-wider)\b[^"']*\buppercase\b[^"']*["']/i;
  const coloredWordRe =
    /<(?:h1|h2)[^>]*>[\s\S]{0,200}<(?:span|em|strong)[^>]*class(?:Name)?=["'][^"']*(?:text-primary|text-accent|text-secondary|bg-gradient)[^"']*["'][^>]*>[\s\S]{0,80}<\/(?:span|em|strong)>/i;

  for (const file of scanFiles) {
    const rel = file.slice(siteDir.length + 1).replace(/\\/g, '/');
    // Studio 内联编辑器等开发态叠加层不计入交付门禁
    if (/\/core\/dev\//i.test(rel) || /InlineEditorOverlay/i.test(rel)) continue;
    const raw = readFileSync(file, 'utf8');
    const isPage = file.endsWith('.astro') || file.endsWith('.tsx');
    if (emojiRe.test(raw)) emojiHits.push(rel);
    if (neonRe.test(raw)) neonHits.push(rel);
    if (isPage && /\b(?:sm:|md:|lg:)/.test(raw)) responsiveCount += 1;
    if (/transition:\s*all\b|transition-all\b/i.test(raw)) transitionAllHits.push(rel);
    if (isPage && eyebrowRe.test(raw)) eyebrowHits.push(rel);
    if (isPage && trackedCapsRe.test(raw)) trackedCapsHits.push(rel);
    if (isPage && coloredWordRe.test(raw)) coloredWordHits.push(rel);
    if (
      isPage &&
      /class(?:Name)?=["'][^"']*\bcard\b[^"']*["'][\s\S]{0,400}class(?:Name)?=["'][^"']*\bcard\b/i.test(
        raw,
      )
    ) {
      cardInCardHits.push(rel);
    }
    if (/:focus-visible|focus-visible:/i.test(raw)) focusVisibleCount += 1;
    if (/prefers-reduced-motion/i.test(raw)) reducedMotionCount += 1;

    if (!isPage) continue;
    let m;
    while ((m = imgSrcRe.exec(raw)) !== null) {
      const imgPath = m[1];
      if (imgPath.startsWith('/_astro/') || imgPath.startsWith('/api/')) continue;
      const inPublic = existsSync(join(siteDir, 'public', imgPath.replace(/^\/+/, '')));
      const inSeedMedia = existsSync(
        join(siteDir, 'seed', 'media', imgPath.replace(/^\/+(?:media\/)?/, '')),
      );
      if (!inPublic && !inSeedMedia) {
        brokenImages.push(`${rel} -> ${imgPath}`);
      }
    }
  }

  push(
    'no-emoji-ui',
    emojiHits.length === 0,
    '矢量图标规范（严禁 Emoji 充当 UI 图标）',
    emojiHits.length === 0
      ? '全部页面组件均未出现 Emoji，符合 @lucide/astro 矢量图标标准'
      : `检测到 Emoji 图标：${emojiHits.slice(0, 4).join(', ')}，请替换为 @lucide/astro`,
    'floor',
  );

  push(
    'no-ai-slop-gradient',
    neonHits.length === 0,
    '克制商业色板（严禁紫粉霓虹渐变俗套）',
    neonHits.length === 0
      ? '色彩克制，未检测到廉价高饱和紫粉渐变'
      : `检测到高饱和俗套渐变：${neonHits.slice(0, 4).join(', ')}`,
    'floor',
  );

  push(
    'zero-broken-images',
    brokenImages.length === 0,
    '零裂图校验（所有本地图片路径真实存在）',
    brokenImages.length === 0
      ? '所有本地图片引用均已核验存在'
      : `存在可能裂图的缺失文件：${brokenImages.slice(0, 5).join('；')}`,
    'floor',
  );

  push(
    'no-eyebrow-labels',
    eyebrowHits.length === 0,
    '禁止 Eyebrow 标签（小字 + 加宽字距 + 全大写）',
    eyebrowHits.length === 0
      ? '未检测到典型 AI eyebrow 标签样式'
      : `疑似 eyebrow：${eyebrowHits.slice(0, 4).join(', ')} — 改用正文字号的句子大小写标签`,
    'floor',
  );

  push(
    'no-tracked-caps-labels',
    trackedCapsHits.length === 0,
    '禁止追踪大写标签（tracking + uppercase）',
    trackedCapsHits.length === 0
      ? '标签未使用追踪大写陋习'
      : `疑似追踪大写标签：${trackedCapsHits.slice(0, 4).join(', ')}`,
    'floor',
  );

  push(
    'no-transition-all',
    transitionAllHits.length === 0,
    '避免 transition: all / transition-all',
    transitionAllHits.length === 0
      ? '动效仅限 transform/opacity/colors/shadow 等明确属性'
      : `检测到 transition-all：${transitionAllHits.slice(0, 4).join(', ')} — 改用 transition-colors / transition-shadow / transition-transform`,
    'reflex',
  );

  push(
    'responsive-coverage',
    pageFiles.length === 0 || responsiveCount >= Math.min(3, pageFiles.length),
    '移动端与多端响应式断点覆盖',
    `共 ${responsiveCount}/${pageFiles.length} 个页面/组件使用了 sm:/md:/lg: 响应式布局`,
    'floor',
  );

  const cssPath = join(siteDir, 'src', 'styles', 'global.css');
  const brandTokensCssPath = join(siteDir, 'src', 'styles', 'brand-tokens.css');
  const cssRaw = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';
  const brandCssRaw = existsSync(brandTokensCssPath) ? readFileSync(brandTokensCssPath, 'utf8') : '';
  const mergedThemeCss = `${cssRaw}\n${brandCssRaw}`;
  const hasThemeBlock = /@plugin\s+["']daisyui\/theme["']|--color-primary/.test(mergedThemeCss);
  push(
    'brand-theme-tokens',
    hasThemeBlock,
    '全局品牌主题 Token 定制 (brand-tokens.css / global.css)',
    hasThemeBlock
      ? '已配置确定性品牌主题变量（OKLCH / DaisyUI theme），避免散落硬编码色值'
      : '建议在 src/styles/brand-tokens.css 或 global.css 中通过 @plugin "daisyui/theme" 声明统一品牌主辅色',
    'floor',
  );

  // 4.5) 已上传品牌 Logo 强制保留门禁（防止构建过程中 Agent 覆盖或丢失 Logo）
  const bpFile = join(siteDir, 'src', 'data', 'site.blueprint.json');
  let expectedLogo = '';
  try {
    const bpDoc = existsSync(bpFile) ? JSON.parse(readFileSync(bpFile, 'utf8')) : null;
    const rawLogo = String(bpDoc?.logoPath || '').trim();
    if (rawLogo) {
      const base = rawLogo.replace(/\\/g, '/').split('/').pop() || '';
      if (/^logo\.[a-z0-9]+$/i.test(base)) expectedLogo = `/${base}`;
    }
  } catch {
    // ignore
  }
  if (expectedLogo) {
    const pubExists = existsSync(join(siteDir, 'public', expectedLogo.replace(/^\/+/, '')));
    const headerFooterFiles = pageFiles.filter((f) => /Header|Footer|BaseLayout/i.test(f));
    const joinedLayout = headerFooterFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
    const rendersLogo =
      joinedLayout.includes(expectedLogo) ||
      /brand\??\.logo|companyLogo|company\.logo/i.test(joinedLayout);
    push(
      'uploaded-logo-preserved',
      pubExists && rendersLogo,
      '已上传品牌 Logo 保留与渲染校验',
      pubExists && rendersLogo
        ? `已上传 Logo (${expectedLogo}) 物理存在且在页眉/布局中保留渲染`
        : !pubExists
          ? `蓝图已上传 Logo (${expectedLogo})，但 public${expectedLogo} 缺失`
          : `蓝图已上传 Logo (${expectedLogo})，但 Header/Footer/Layout 未检测到 Logo 渲染逻辑，禁止丢弃已上传 Logo`,
      'floor',
    );
  }

  // Reflex：模型默认陋习（不计 allPassed，但降分）
  push(
    'no-colored-word-headline',
    coloredWordHits.length === 0,
    '标题内避免单彩色强调词（AI 标题俗套）',
    coloredWordHits.length === 0
      ? '标题未使用单彩色 span 强调'
      : `疑似单彩词标题：${coloredWordHits.slice(0, 4).join(', ')}`,
    'reflex',
  );

  push(
    'no-card-in-card',
    cardInCardHits.length === 0,
    '避免卡片套卡片',
    cardInCardHits.length === 0
      ? '未检测到明显 card-in-card'
      : `疑似卡片嵌套：${cardInCardHits.slice(0, 4).join(', ')}`,
    'reflex',
  );

  // Finish：工艺加分，不挡上线
  push(
    'focus-visible-coverage',
    focusVisibleCount >= 1 || scanFiles.length === 0,
    '交互焦点可见（:focus-visible）',
    focusVisibleCount >= 1
      ? `已在 ${focusVisibleCount} 处声明 focus-visible`
      : '建议在 global.css 为 interactive 元素声明 :focus-visible',
    'finish',
  );

  push(
    'prefers-reduced-motion',
    reducedMotionCount >= 1,
    '动效尊重 prefers-reduced-motion',
    reducedMotionCount >= 1
      ? '已声明 reduced-motion 回退'
      : '建议在 global.css 提供 prefers-reduced-motion: reduce 回退（有动效时必做）',
    'finish',
  );

  // 有 daisy theme 时允许 system 回退；仅当硬写 Inter/Roboto 且无自有字体变量时告警
  const weakFont =
    /font-family\s*:\s*['"]?(?:Inter|Roboto|Open Sans)['"]?\s*,/i.test(cssRaw) &&
    !/--font-|font-display|fontFamily|@font-face/i.test(cssRaw);
  push(
    'expressive-typography',
    !weakFont,
    '避免默认 AI 字体栈（Inter/Roboto 等独占）',
    weakFont
      ? 'global.css 疑似仅用 Inter/Roboto — 请按蓝图 visualContract 引入展示/正文字体对'
      : '字体声明未落入典型 AI 默认栈独占',
    'finish',
  );

  // 5) 导航栏零 404 路由完整性检查（兼容多语种 [locale] 与单页/单语种根路由及 #anchor）
  const tplManifest = readTemplateManifest(siteDir);
  const auditRules = tplManifest?.auditRules || {};
  const missingRoutes = [];
  const siteCfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  const navMenuSeed = join(siteDir, 'seed', 'nav_menu.json');
  const navItemSeed = join(siteDir, 'seed', 'nav_menu_item.json');
  const navHrefsFor404 = [];
  if (existsSync(navItemSeed)) {
    try {
      const itemSeed = JSON.parse(readFileSync(navItemSeed, 'utf8'));
      const seedItems = Array.isArray(itemSeed?.items) ? itemSeed.items : [];
      for (const row of seedItems) {
        const locales = row?.locales && typeof row.locales === 'object' ? row.locales : {};
        for (const loc of Object.values(locales)) {
          const rawHref = String(loc?.href || '').trim();
          if (!rawHref || rawHref.startsWith('#') || /^https?:\/\//i.test(rawHref)) continue;
          navHrefsFor404.push(rawHref);
        }
      }
    } catch {
      // ignore
    }
  }
  const seen404 = new Set();
  for (const rawHref of navHrefsFor404) {
    const href = rawHref.split('#')[0].split('?')[0].replace(/^\/+|\/+$/g, '');
    if (!href || seen404.has(href)) continue;
    seen404.add(href);
    const candidates = [
      join(siteDir, 'src', 'pages', '[locale]', `${href}.astro`),
      join(siteDir, 'src', 'pages', '[locale]', href, 'index.astro'),
      join(siteDir, 'src', 'pages', `${href}.astro`),
      join(siteDir, 'src', 'pages', href, 'index.astro'),
    ];
    if (!candidates.some((p) => existsSync(p))) {
      missingRoutes.push(`/${href}`);
    }
  }
  push(
    'zero-404-nav-routes',
    missingRoutes.length === 0,
    '导航栏目零 404 路由完整性校验',
    missingRoutes.length === 0
      ? 'seed/nav_menu_item.json 中全部导航栏目均已具备对应页面路由，无 404 死链'
      : `以下导航栏目缺失对应页面文件导致 404：${missingRoutes.join('、')}，请立即在 src/pages/ 下补齐`,
    'floor',
  );

  // 5.5) 导航 seed 就绪（运行时唯一真源）
  const hasNavSeeds = existsSync(navMenuSeed) && existsSync(navItemSeed);
  let navSeedAligned = hasNavSeeds;
  let navSeedDetail = hasNavSeeds
    ? 'seed/nav_menu.json 与 nav_menu_item.json 已存在'
    : '缺少 seed/nav_menu.json 或 seed/nav_menu_item.json';
  if (hasNavSeeds) {
    try {
      const itemSeed = JSON.parse(readFileSync(navItemSeed, 'utf8'));
      const seedItems = Array.isArray(itemSeed?.items) ? itemSeed.items : [];
      if (!seedItems.length) {
        navSeedAligned = false;
        navSeedDetail = 'seed/nav_menu_item.json 存在但 items 为空';
      } else {
        navSeedDetail = `导航 seed 就绪（${seedItems.length} 项）`;
      }
    } catch (e) {
      navSeedAligned = false;
      navSeedDetail = `导航 seed 解析失败：${e instanceof Error ? e.message : String(e)}`;
    }
  }
  push('nav-seed-aligned', navSeedAligned, '导航 seed 就绪', navSeedDetail, 'floor');

  // 6) 首页视觉重构、章节密度与“模板演示品牌清零”强校验（防止 Agent 直接拿演示模板当完成品交差）
  const customHomeRel = typeof auditRules.homepageFile === 'string' ? auditRules.homepageFile.trim() : '';
  const localeHomePath = join(siteDir, 'src', 'pages', '[locale]', 'index.astro');
  const rootHomePath = join(siteDir, 'src', 'pages', 'index.astro');
  const customHomePath = customHomeRel ? join(siteDir, customHomeRel) : '';
  const homePath =
    customHomePath && existsSync(customHomePath)
      ? customHomePath
      : existsSync(localeHomePath)
        ? localeHomePath
        : rootHomePath;
  const homeRaw = existsSync(homePath) ? readFileSync(homePath, 'utf8') : '';
  const sectionCount = (homeRaw.match(/<section\b/gi) || []).length;
  const minSections = typeof auditRules.minHomepageSections === 'number' ? auditRules.minHomepageSections : 5;

  const starterDemoBrandRe =
    /Replace Brand|Industrial OEM & Precision Engineering|工业级精密工程与 OEM 制造|PrecisionTech Solutions|PrecisionTech|精工智测科技|FlowPulse 脉动|FlowPulse Launch|FlowPulse|Signal & Craft|BenchMark Pick|BenchMark 严选评测|PulseWire Briefing|PulseWire 行业脉搏|ClearDocs Knowledge Hub|ClearDocs 知识库|CraftCircle Forum|CraftCircle 创客|Custom Studio Site|AeroDesk Pro X1|FlexRise Lite S2/;

  const demoHits = [];
  if (starterDemoBrandRe.test(homeRaw)) {
    demoHits.push(homePath.slice(siteDir.length + 1).replace(/\\/g, '/'));
  }
  const seedJsonFiles = walkFiles(join(siteDir, 'seed'), ['.json']);
  for (const sf of seedJsonFiles) {
    if (sf.endsWith('seed.manifest.json')) continue;
    try {
      const sRaw = readFileSync(sf, 'utf8');
      if (starterDemoBrandRe.test(sRaw)) {
        demoHits.push(sf.slice(siteDir.length + 1).replace(/\\/g, '/'));
      }
    } catch {
      // ignore
    }
  }

  const hasStarterPlaceholder = demoHits.length > 0;
  // Prefer data-bound sections (length guards / loaders) over raw <section> count — empty title shells used to pass.
  const hasHomeLoaders =
    /load(?:ContentBlocks|Products|Articles|Cases|Faqs|Testimonials|Offers|Roundups|Boards|Threads|DocPages|Questions|CompanyProfile)\s*\(/.test(
      homeRaw,
    );
  const conditionalGuards = (homeRaw.match(/\.length\s*>\s*0/g) || []).length;
  const hasMappedLists = /\.map\s*\(/.test(homeRaw);
  // Prefer length guards (no empty title shells); allow explorer/list homes that map loader data.
  const contentWiringOk =
    hasHomeLoaders && (conditionalGuards >= 2 || (conditionalGuards >= 1 && hasMappedLists) || hasMappedLists);
  const structureOk = sectionCount >= minSections;
  const homepageRichOk = structureOk && contentWiringOk && !hasStarterPlaceholder;
  push(
    'homepage-rich-sections',
    homepageRichOk,
    `首页商业级重构（≥ ${minSections} 章节 + loader 绑定列表 + 零演示品牌）`,
    homepageRichOk
      ? `首页 ${sectionCount} 个 section；loader 绑定（length 守卫 ${conditionalGuards}）；演示品牌已清`
      : hasStarterPlaceholder
        ? `仍残留模板演示品牌（${demoHits.slice(0, 4).join('、')}）— 须按主题重写 seed 与首页`
        : !structureOk
          ? `当前首页仅 ${sectionCount} 个章节（需要 ≥ ${minSections}）`
          : !hasHomeLoaders
            ? '首页未通过 site-loader 拉数（禁止纯静态标题壳）'
            : '首页未把 loader 数据渲染为列表/条件区块（易出现只有标题的空模块）',
    'floor',
  );

  // Hero 信息预算（Reflex）：首个 section 内可见文案不宜过载
  const firstSection = homeRaw.match(/<section\b[\s\S]*?<\/section>/i)?.[0] || '';
  const heroTextApprox = firstSection
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const heroWordCount = heroTextApprox ? heroTextApprox.split(/\s+/).length : 0;
  push(
    'hero-copy-budget',
    !firstSection || heroWordCount <= 90,
    '首屏 Hero 文案预算（约 ≤90 词）',
    !firstSection
      ? '首页尚无 section，跳过 Hero 预算'
      : heroWordCount <= 90
        ? `首个 section 约 ${heroWordCount} 词，符合首屏信息预算`
        : `首个 section 约 ${heroWordCount} 词偏多 — 压到标题 + 一句支撑 + CTA`,
    'reflex',
  );

  // Copy-lint（假数据 Floor；AI 填充 / 空壳 CTA Reflex）
  try {
    for (const c of copyLintChecks(siteDir)) {
      push(c.id, c.ok, c.title, c.detail, c.tier || 'reflex');
    }
  } catch {
    // copy-lint 失败不阻断主审计
  }

  // 开源摄影署名：使用了 Wikimedia / upload.wikimedia / data-wd-slot 时，页脚或 figcaption 应有 credit
  const allPageRaw = pageFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
  const usesOpenPhotos =
    /upload\.wikimedia\.org|data-wd-slot|WdVisualSlot/i.test(allPageRaw) ||
    /webdesign_search_open_photos|OPEN_PHOTO/i.test(allPageRaw);
  const hasPhotoCredit =
    /Photo credits?:|photo credits?:|Wikimedia Commons|figcaption[\s\S]{0,120}(?:CC |Public Domain|credit)/i.test(
      allPageRaw,
    ) || /credit=\{|credit="/i.test(allPageRaw);
  if (usesOpenPhotos) {
    push(
      'open-photo-credits',
      hasPhotoCredit,
      '开源摄影署名（页脚汇总或 WdVisualSlot credit）',
      hasPhotoCredit
        ? '已检测到摄影署名 / credit 传递'
        : '页面使用了开源摄影或 data-wd-slot，但未检测到 credit / Photo credits 行 — 在页脚汇总署名或给 WdVisualSlot 传 credit',
      'reflex',
    );
  }

  if (auditRules.requireSponsoredRel) {
    const hasSponsored = pageFiles.some((f) => /rel=["'][^"']*sponsored/i.test(readFileSync(f, 'utf8')));
    push(
      'affiliate-sponsored-rel',
      hasSponsored,
      '联盟外链合规属性 (rel="sponsored nofollow noopener")',
      hasSponsored
        ? '已检测到规范的 rel="sponsored …" 外链属性'
        : '联盟营销站外链 CTA 必须包含 rel="sponsored nofollow noopener"',
      'floor',
    );
  }

  // Finish：风格包符合度（选了 stylePack 时才检；不挡上线）
  try {
    const siteCfgPath = join(siteDir, 'src', 'data', 'site.config.json');
    const bpPath = join(siteDir, 'src', 'data', 'site.blueprint.json');
    const siteCfg = existsSync(siteCfgPath)
      ? JSON.parse(readFileSync(siteCfgPath, 'utf8'))
      : {};
    const bp = existsSync(bpPath) ? JSON.parse(readFileSync(bpPath, 'utf8')) : {};
    const styleAudit = auditStylePackConformance(
      {
        stylePackId: bp.stylePackId || siteCfg.brand?.stylePackId,
        primaryColor: bp.primaryColor || siteCfg.brand?.primaryColor,
        accentColor: bp.accentColor || siteCfg.brand?.accentColor,
        surfaceMode: bp.surfaceMode || siteCfg.brand?.surfaceMode,
        visualContract: bp.visualContract || siteCfg.brand?.visualContract,
      },
      siteCfg,
    );
    if (styleAudit.active) {
      for (const c of styleAudit.checks) {
        push(c.id, c.ok, c.title, c.detail, c.tier || 'finish');
      }
    }
  } catch {
    // 风格包体检失败不阻断主审计
  }

  const tiers = summarizeUiTiers(checks);
  // score：Floor + Reflex（Finish 不拉分）；allPassed 仅 Floor
  const scored = checks.filter((c) => c.tier === 'floor' || c.tier === 'reflex');
  const scoredPassed = scored.filter((c) => c.ok).length;
  return {
    siteKey,
    score: scored.length ? Math.round((scoredPassed / scored.length) * 100) : 100,
    passed: scoredPassed,
    total: scored.length,
    allPassed: tiers.floor.allPassed,
    tiers,
    checks,
  };
}

/**
 * 1.5 静态 + 真浏览器渲染双层 UI 视觉体检（可选 includeRender=true 时合并 Playwright/Puppeteer 实测）。
 */
export async function auditSiteUiQualityWithRender(
  siteDir,
  siteKey,
  { previewUrl = '', includeRender = false } = {},
) {
  const base = auditSiteUiQuality(siteDir, siteKey);
  if (!includeRender) return base;
  const render = await runBrowserRenderAudit(previewUrl);
  if (!render.available || render.checks.length === 0) {
    return {
      ...base,
      renderAudit: {
        available: false,
        reason: render.reason || '未运行真浏览器渲染体检',
      },
    };
  }
  const mergedChecks = [...base.checks, ...render.checks];
  const tiers = summarizeUiTiers(mergedChecks);
  const scored = mergedChecks.filter((c) => c.tier === 'floor' || c.tier === 'reflex');
  const scoredPassed = scored.filter((c) => c.ok).length;
  return {
    siteKey,
    score: scored.length ? Math.round((scoredPassed / scored.length) * 100) : 100,
    passed: scoredPassed,
    total: scored.length,
    allPassed: tiers.floor.allPassed,
    tiers,
    checks: mergedChecks,
    renderAudit: {
      available: true,
      driver: render.driver,
      url: render.url,
    },
  };
}

/**
 * 2. 轻量参考站点设计提取器（零外部 Key：抓取标题、导航结构、章节 H1-H3 骨架、CSS 色值与字体栈）。
 */
export async function inspectReferenceSite(rawUrl) {
  const urlStr = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(urlStr)) {
    throw new Error('参考网站 URL 必须以 http:// 或 https:// 开头');
  }
  const res = await fetch(urlStr, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`参考网站返回 HTTP ${res.status}（如遇反爬请尝试使用 firecrawl/scrapling 工具或上传截图）`);
  }
  const html = (await res.text()).slice(0, 350000);
  const stripTags = (s) =>
    String(s || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const metaDesc =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1] ||
    '';

  const extractTags = (tag, limit = 12) => {
    const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
    const items = [];
    let m;
    while ((m = re.exec(html)) !== null && items.length < limit) {
      const text = stripTags(m[1]);
      if (text && text.length <= 120) items.push(text);
    }
    return [...new Set(items)];
  };

  const navMatch = html.match(/<nav[\s\S]*?<\/nav>/i)?.[0] || html.match(/<header[\s\S]*?<\/header>/i)?.[0] || '';
  const navLinks = [];
  const linkRe = /<a[^>]*>([\s\S]*?)<\/a>/gi;
  let lm;
  while ((lm = linkRe.exec(navMatch)) !== null && navLinks.length < 14) {
    const t = stripTags(lm[1]);
    if (t && t.length <= 32 && !navLinks.includes(t)) navLinks.push(t);
  }

  // 提取页面高频十六进制色值与字体声明
  const hexCounts = new Map();
  const hexRe = /#([0-9a-fA-F]{6})\b/g;
  let hm;
  while ((hm = hexRe.exec(html)) !== null) {
    const hex = `#${hm[1].toLowerCase()}`;
    hexCounts.set(hex, (hexCounts.get(hex) || 0) + 1);
  }
  const topColors = [...hexCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([c]) => c);

  const fonts = [];
  const fontRe = /font-family\s*:\s*([^;}{"']+)/gi;
  let fm;
  while ((fm = fontRe.exec(html)) !== null && fonts.length < 6) {
    const f = fm[1].trim();
    if (f && !fonts.includes(f)) fonts.push(f);
  }

  const h1 = extractTags('h1', 3);
  const h2 = extractTags('h2', 12);

  // 粗分主/辅色：偏深作 primary，偏饱和作 accent（启发式，仅供 Agent 起步）
  const luminance = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  const nonNearWhite = topColors.filter((c) => luminance(c) < 0.92 && luminance(c) > 0.05);
  const primaryGuess = nonNearWhite.find((c) => luminance(c) < 0.45) || nonNearWhite[0] || '';
  const accentGuess =
    nonNearWhite.find((c) => c !== primaryGuess && Math.abs(luminance(c) - 0.5) < 0.35) ||
    nonNearWhite.find((c) => c !== primaryGuess) ||
    '';

  const heroLayoutGuess = (() => {
    const headChunk = html.slice(0, Math.min(html.length, 80000)).toLowerCase();
    if (/grid-cols-2|display:\s*grid|two-column|split/i.test(headChunk)) return 'split';
    if (/full-?screen|min-h-screen|100vh|hero.*cover/i.test(headChunk)) return 'fullscreen';
    if (/magazine|editorial|col-span/i.test(headChunk)) return 'editorial';
    return 'centered';
  })();

  const suggestedStylePack = suggestStylePackFromSignals({
    primaryColor: primaryGuess,
  });

  const designBrief = {
    suggestedPrimary: primaryGuess,
    suggestedAccent: accentGuess,
    suggestedFonts: fonts.slice(0, 3),
    suggestedHeroLayout: heroLayoutGuess,
    suggestedStylePack,
    sectionRhythm: h2.slice(0, 8),
    navOutline: navLinks.slice(0, 10),
    actionablePrompt: [
      primaryGuess || accentGuess
        ? `Palette cue: primary ${primaryGuess || '(infer)'} · accent ${accentGuess || '(infer)'} — map into DaisyUI theme tokens, do not copy brand assets.`
        : 'Palette cue: few public hexes found — keep blueprint colors and refine contrast.',
      suggestedStylePack
        ? `Style pack cue: nearest curated pack \`${suggestedStylePack.id}\` (${suggestedStylePack.name}, ~${suggestedStylePack.score}% primary match). Apply via blueprint stylePackId — do not paste third-party DESIGN.md verbatim.`
        : 'Style pack cue: no close curated pack — keep visualContract from blueprint.',
      fonts.length
        ? `Typography cue: ${fonts.slice(0, 2).join(' / ')} — pick distinct display/body roles in visualContract; avoid Inter/Roboto monopoly.`
        : 'Typography cue: no public font-family found — set expressive display/body via visualContract.',
      `Hero posture cue: prefer \`${heroLayoutGuess}\` for first viewport (brand hero-level + one headline + one sentence + CTA).`,
      h2.length
        ? `Section rhythm cue: ${h2.slice(0, 6).join(' → ')} — adapt to site-type archetypes; do not clone copyrighted layout wholesale.`
        : 'Section rhythm cue: sparse headings — follow modern-layout-archetypes for the locked site type.',
    ].join('\n'),
  };

  return {
    ok: true,
    url: urlStr,
    title,
    description: metaDesc,
    navItems: navLinks,
    h1,
    h2,
    topColors,
    fonts,
    designBrief,
    note: '以上为参考站点公开结构与视觉信号摘要（含 designBrief 可执行提示）；请借鉴其布局节奏与美学层次，严禁照抄品牌商标与版权图片。',
  };
}

/**
 * Phase C：UI 工艺旁路报告（Reflex + Finish 为主），不替代 Floor 硬门禁。
 * 供 MCP / Studio 质量体检展示「可改进项」清单。
 */
export function buildUiCraftReport(uiQualityResult) {
  const checks = Array.isArray(uiQualityResult?.checks) ? uiQualityResult.checks : [];
  const reflexFails = checks.filter((c) => c.tier === 'reflex' && !c.ok);
  const finishFails = checks.filter((c) => c.tier === 'finish' && !c.ok);
  const floorFails = checks.filter((c) => (c.tier === 'floor' || !c.tier) && !c.ok);
  const recommendations = [
    ...floorFails.map((c) => ({
      priority: 'P0',
      id: c.id,
      title: c.title,
      detail: c.detail,
      action: '必须修复后才能宣称 UI Floor 通过',
    })),
    ...reflexFails.map((c) => ({
      priority: 'P1',
      id: c.id,
      title: c.title,
      detail: c.detail,
      action: '默认应修；若有品牌理由可在报告中声明豁免',
    })),
    ...finishFails.map((c) => ({
      priority: 'P2',
      id: c.id,
      title: c.title,
      detail: c.detail,
      action: '工艺加分项，建议补齐',
    })),
  ];
  return {
    siteKey: uiQualityResult?.siteKey || '',
    floorPassed: Boolean(uiQualityResult?.tiers?.floor?.allPassed ?? uiQualityResult?.allPassed),
    recommendationCount: recommendations.length,
    recommendations,
    summary:
      recommendations.length === 0
        ? 'Floor / Reflex / Finish 均无待办'
        : `待办 ${recommendations.length} 项（P0 ${floorFails.length} · P1 ${reflexFails.length} · P2 ${finishFails.length}）`,
  };
}

/** UI chrome 短标签白名单（不计入硬编码营销密度） */
const UI_CHROME_ALLOW_RE =
  /Home|About|Contact|Products|Articles|Cases|FAQ|More|All |View |Read |Back |Submit|Get a Quote|Learn More|首页|关于|联系|产品|文章|案例|更多|查看|阅读|返回|提交|询盘|了解更多/i;

/**
 * CMS / seed 就绪审计：modules ↔ contract ↔ seed+manifest，content_block 接线，首页硬编码营销密度。
 * 供 MCP `webdesign_audit_cms_readiness` 与上线预检调用。
 */
export function auditSiteCmsReadiness(siteDir, siteKey) {
  const checks = [];
  const push = (id, ok, title, detail) => checks.push({ id, ok: Boolean(ok), title, detail });

  const cfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  let cfg = {};
  try {
    cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
  } catch {
    cfg = {};
  }
  const enabledModules = Array.isArray(cfg.enabledModules) ? cfg.enabledModules.map(String) : [];

  let collections = [];
  try {
    collections = extractCollectionsFromContractTs(siteDir) || [];
  } catch (err) {
    push(
      'contract-parse',
      false,
      '可解析 collections.contract.ts',
      err instanceof Error ? err.message : String(err),
    );
  }

  const publicLogicals = new Set();
  for (const col of collections) {
    const logical = String(col.logical || '').trim();
    const apiMode = String(col.apiMode || 'public_read');
    if (!logical || apiMode === 'submit_only') continue;
    publicLogicals.add(logical);
  }
  if (publicLogicals.size === 0 && enabledModules.length) {
    for (const id of enabledModules) {
      if (id === 'member_auth' || id === 'inquiry' || id === 'online_message') continue;
      publicLogicals.add(id);
    }
  }

  const manifestPath = join(siteDir, 'seed', 'seed.manifest.json');
  let seedOrder = [];
  if (existsSync(manifestPath)) {
    try {
      const man = JSON.parse(readFileSync(manifestPath, 'utf8'));
      seedOrder = Array.isArray(man.seedOrder) ? man.seedOrder.map(String) : [];
    } catch {
      seedOrder = [];
    }
  }
  push(
    'seed-manifest-exists',
    existsSync(manifestPath) && seedOrder.length > 0,
    'seed.manifest.json 存在且含 seedOrder',
    existsSync(manifestPath) ? `seedOrder ${seedOrder.length} 项` : '缺少 seed/seed.manifest.json',
  );

  const missingSeedFiles = [];
  const missingManifest = [];
  const emptySeeds = [];
  for (const logical of publicLogicals) {
    if (logical === 'nav_menu' || logical === 'nav_menu_item') continue;
    const fileName = `${logical}.json`;
    const seedPath = join(siteDir, 'seed', fileName);
    if (!existsSync(seedPath)) {
      missingSeedFiles.push(fileName);
      continue;
    }
    if (!seedOrder.includes(fileName)) missingManifest.push(fileName);
    try {
      const doc = JSON.parse(readFileSync(seedPath, 'utf8'));
      const items = Array.isArray(doc?.items) ? doc.items : [];
      if (items.length === 0) emptySeeds.push(fileName);
    } catch {
      emptySeeds.push(fileName);
    }
  }

  for (const navFile of ['nav_menu.json', 'nav_menu_item.json']) {
    if (!existsSync(join(siteDir, 'seed', navFile))) missingSeedFiles.push(navFile);
    else if (!seedOrder.includes(navFile)) missingManifest.push(navFile);
  }

  push(
    'seed-files-for-modules',
    missingSeedFiles.length === 0,
    '每个 public_read 模块均有 seed/{logical}.json',
    missingSeedFiles.length
      ? `缺失：${missingSeedFiles.slice(0, 8).join(', ')}`
      : `已覆盖 ${publicLogicals.size} 个集合 seed`,
  );
  push(
    'seed-manifest-membership',
    missingManifest.length === 0,
    'seed.manifest seedOrder 覆盖全部模块 seed',
    missingManifest.length
      ? `未列入 manifest：${missingManifest.slice(0, 8).join(', ')}`
      : 'manifest 与模块 seed 对齐',
  );
  push(
    'seed-non-empty',
    emptySeeds.length === 0,
    '关键 seed 条目非空',
    emptySeeds.length ? `空 seed：${emptySeeds.slice(0, 8).join(', ')}` : '关键 seed 均含条目',
  );

  // Locale key parity: every seed item must include each site.config.locales entry (English-first OK)
  let configuredLocales = [];
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    configuredLocales = Array.isArray(cfg.locales)
      ? cfg.locales.map((l) => String(l || '').trim()).filter(Boolean)
      : [];
  } catch {
    configuredLocales = [];
  }
  const localeParityGaps = [];
  if (configuredLocales.length) {
    for (const logical of publicLogicals) {
      if (logical === 'nav_menu' || logical === 'nav_menu_item') continue;
      const seedPath = join(siteDir, 'seed', `${logical}.json`);
      if (!existsSync(seedPath)) continue;
      try {
        const doc = JSON.parse(readFileSync(seedPath, 'utf8'));
        const items = Array.isArray(doc?.items) ? doc.items : [];
        items.forEach((item, idx) => {
          const locs =
            item?.locales && typeof item.locales === 'object' ? Object.keys(item.locales) : [];
          for (const need of configuredLocales) {
            if (!locs.includes(need)) {
              localeParityGaps.push(`${logical}#${idx} missing ${need}`);
            }
          }
        });
      } catch {
        localeParityGaps.push(`${logical}:parse-error`);
      }
    }
    // nav items too
    const navPath = join(siteDir, 'seed', 'nav_menu_item.json');
    if (existsSync(navPath)) {
      try {
        const doc = JSON.parse(readFileSync(navPath, 'utf8'));
        const items = Array.isArray(doc?.items) ? doc.items : [];
        items.forEach((item, idx) => {
          const locs =
            item?.locales && typeof item.locales === 'object' ? Object.keys(item.locales) : [];
          for (const need of configuredLocales) {
            if (!locs.includes(need)) {
              localeParityGaps.push(`nav_menu_item#${idx} missing ${need}`);
            }
          }
        });
      } catch {
        localeParityGaps.push('nav_menu_item:parse-error');
      }
    }
  }
  push(
    'seed-locale-parity',
    localeParityGaps.length === 0,
    'seed 语种键与 site.config.locales 对齐',
    localeParityGaps.length
      ? `缺语种键：${localeParityGaps.slice(0, 8).join(', ')}`
      : configuredLocales.length
        ? `已对齐 ${configuredLocales.join(', ')}`
        : 'site.config.locales 为空（跳过）',
  );

  const contentBlockEnabled =
    publicLogicals.has('content_block') || enabledModules.includes('content_block');
  if (contentBlockEnabled) {
    const blockPath = join(siteDir, 'seed', 'content_block.json');
    let hasHero = false;
    let hasCta = false;
    if (existsSync(blockPath)) {
      try {
        const doc = JSON.parse(readFileSync(blockPath, 'utf8'));
        const items = Array.isArray(doc?.items) ? doc.items : [];
        for (const item of items) {
          const locales = item?.locales && typeof item.locales === 'object' ? item.locales : {};
          for (const loc of Object.values(locales)) {
            const key = String(loc?.block_key || '').trim();
            if (key === 'hero') hasHero = true;
            if (key === 'cta') hasCta = true;
          }
        }
      } catch {
        // ignore
      }
    }
    push(
      'content-block-keys',
      hasHero && hasCta,
      'content_block 含 hero 与 cta 块',
      hasHero && hasCta
        ? '已检测到 hero / cta'
        : `缺少 ${[!hasHero && 'hero', !hasCta && 'cta'].filter(Boolean).join(' / ')}`,
    );

    // Depth: features block must carry ≥2 rewritten cards (avoids title-only homepage modules)
    let featuresOk = true;
    let featuresDetail = '无 features 块（跳过）';
    if (existsSync(blockPath)) {
      try {
        const doc = JSON.parse(readFileSync(blockPath, 'utf8'));
        const items = Array.isArray(doc?.items) ? doc.items : [];
        let sawFeatures = false;
        let maxRewritten = 0;
        for (const item of items) {
          const locales = item?.locales && typeof item.locales === 'object' ? item.locales : {};
          for (const loc of Object.values(locales)) {
            if (String(loc?.block_key || '').trim() !== 'features') continue;
            sawFeatures = true;
            const cards = Array.isArray(loc?.extra_json?.items) ? loc.extra_json.items : [];
            const rewritten = cards.filter((c) => {
              const blob = `${c?.title || ''} ${c?.desc || c?.description || ''}`.trim();
              return (
                Boolean(blob) &&
                !/replace with a real|capability (one|two|three)|请改写为真实/i.test(blob)
              );
            });
            maxRewritten = Math.max(maxRewritten, rewritten.length);
          }
        }
        if (sawFeatures) {
          featuresOk = maxRewritten >= 2;
          featuresDetail = featuresOk
            ? `features 含 ≥2 张已改写卡片`
            : 'features 块仍为标题壳或脚手架文案（需 ≥2 张真实卡片）';
        }
      } catch {
        featuresOk = false;
        featuresDetail = 'content_block.json 解析失败';
      }
    }
    push(
      'content-block-features-depth',
      featuresOk,
      'content_block features 有实质卡片',
      featuresDetail,
    );

    const localeHomePath = join(siteDir, 'src', 'pages', '[locale]', 'index.astro');
    const rootHomePath = join(siteDir, 'src', 'pages', 'index.astro');
    const landingView = join(siteDir, 'src', 'components', 'LandingPageView.astro');
    const homeCandidates = [localeHomePath, rootHomePath, landingView].filter((p) => existsSync(p));
    const homeJoined = homeCandidates.map((p) => readFileSync(p, 'utf8')).join('\n');
    const usesContentBlockLoader =
      /loadContentBlocks\s*\(/.test(homeJoined) || /blocks\.hero|blocks\[.hero/.test(homeJoined);
    push(
      'homepage-uses-content-block',
      usesContentBlockLoader,
      '首页调用 content_block loader',
      usesContentBlockLoader
        ? '首页已引用 loadContentBlocks'
        : '启用了 content_block 但首页未调用 loadContentBlocks',
    );
  } else {
    push('content-block-keys', true, 'content_block 未启用（跳过）', '模块未启用 content_block');
    push(
      'content-block-features-depth',
      true,
      'content_block 未启用（跳过）',
      '模块未启用 content_block',
    );
    push(
      'homepage-uses-content-block',
      true,
      'content_block 未启用（跳过）',
      '模块未启用 content_block',
    );
  }

  // Entity detail depth + leftover scaffold markers
  const ENTITY_DEPTH = [
    'product',
    'article',
    'case_study',
    'page',
    'industry',
    'resource',
    'faq',
    'doc_page',
    'question',
    'offer',
  ];
  const thinEntities = [];
  const stubResidues = [];
  const STUB_MARK_RE =
    /replace this (?:stub|.*stub)|replace with (?:the |a |plan |outcomes)|rewrite this|rewrite these|-stub-1\b|sample (?:answer|question) \(replace\)|请将此 .+ stub|请改写|请替换|示例(?:问题|回答).*(?:请替换)|Replace this .+ stub/i;
  for (const logical of publicLogicals) {
    if (!ENTITY_DEPTH.includes(logical)) continue;
    const seedPath = join(siteDir, 'seed', `${logical}.json`);
    if (!existsSync(seedPath)) continue;
    try {
      const doc = JSON.parse(readFileSync(seedPath, 'utf8'));
      const items = Array.isArray(doc?.items) ? doc.items : [];
      for (const item of items) {
        const locales = item?.locales && typeof item.locales === 'object' ? item.locales : {};
        for (const [locKey, loc] of Object.entries(locales)) {
          const blob = JSON.stringify(loc || {});
          if (STUB_MARK_RE.test(blob) || String(loc?.slug || '').endsWith('-stub-1')) {
            stubResidues.push(`${logical}@${locKey}`);
          }
          if (logical === 'case_study') {
            const ok =
              String(loc?.challenge || '').trim() &&
              String(loc?.solution || '').trim() &&
              !STUB_MARK_RE.test(`${loc?.challenge || ''} ${loc?.solution || ''}`);
            if (!ok) thinEntities.push(`${logical}@${locKey}`);
          } else if (logical === 'faq') {
            const ans = String(loc?.answer || '').trim();
            if (!ans || STUB_MARK_RE.test(ans)) thinEntities.push(`${logical}@${locKey}`);
          } else if (logical === 'offer') {
            const summary = String(loc?.summary || loc?.content || '').replace(/<[^>]+>/g, '').trim();
            if (!summary || STUB_MARK_RE.test(summary)) thinEntities.push(`${logical}@${locKey}`);
          } else {
            const body = String(loc?.content || '').replace(/<[^>]+>/g, '').trim();
            if (!body || STUB_MARK_RE.test(String(loc?.content || ''))) {
              thinEntities.push(`${logical}@${locKey}`);
            }
          }
        }
      }
    } catch {
      thinEntities.push(`${logical}:parse-error`);
    }
  }
  push(
    'entity-detail-depth',
    thinEntities.length === 0,
    '列表实体含详情正文（非空壳）',
    thinEntities.length
      ? `正文过薄或仍为 stub：${thinEntities.slice(0, 8).join(', ')}`
      : 'product/article/case/page 等详情字段已充实',
  );
  push(
    'seed-stub-residue',
    stubResidues.length === 0,
    '无脚手架 stub 残留',
    stubResidues.length
      ? `仍含 Replace-stub / stub-1：${stubResidues.slice(0, 8).join(', ')}`
      : '未检测到 scaffold stub 标记',
  );

  // seed-registry must list every public logical that has a seed file (else mock reads emptyList)
  const registryPath = join(siteDir, 'src', 'core', 'cms', 'seed-registry.ts');
  const registryMissing = [];
  if (existsSync(registryPath)) {
    const regSrc = readFileSync(registryPath, 'utf8');
    for (const logical of publicLogicals) {
      if (logical === 'nav_menu' || logical === 'nav_menu_item') continue;
      const seedPath = join(siteDir, 'seed', `${logical}.json`);
      if (!existsSync(seedPath)) continue;
      if (!new RegExp(`\\b${logical}\\b`).test(regSrc)) registryMissing.push(logical);
    }
  }
  push(
    'seed-registry-coverage',
    registryMissing.length === 0,
    'seed-registry 覆盖已启用 seed',
    registryMissing.length
      ? `registry 未注册：${registryMissing.slice(0, 8).join(', ')}（mock 下列表/详情会空）`
      : 'registry 与模块 seed 对齐',
  );

  // Enabled module: detail [slug] must exist and must not be stub-kill
  const SLUG_MODULE_ROUTES = [
    { module: 'product', rels: [join('src', 'pages', '[locale]', 'products', '[slug].astro')] },
    { module: 'article', rels: [join('src', 'pages', '[locale]', 'articles', '[slug].astro')] },
    { module: 'case_study', rels: [join('src', 'pages', '[locale]', 'cases', '[slug].astro')] },
    { module: 'page', rels: [join('src', 'pages', '[locale]', 'p', '[slug].astro')] },
    {
      module: 'industry',
      rels: [
        join('src', 'pages', '[locale]', 'industries', '[slug].astro'),
        join('src', 'pages', '[locale]', 'solutions', '[slug].astro'),
      ],
      anyOf: true,
    },
    { module: 'doc_page', rels: [join('src', 'pages', '[locale]', 'docs', '[slug].astro')] },
    { module: 'question', rels: [join('src', 'pages', '[locale]', 'questions', '[slug].astro')] },
    { module: 'offer', rels: [join('src', 'pages', '[locale]', 'reviews', '[slug].astro')] },
    { module: 'roundup', rels: [join('src', 'pages', '[locale]', 'roundups', '[slug].astro')] },
  ];
  const stubKilledLive = [];
  for (const row of SLUG_MODULE_ROUTES) {
    if (!enabledModules.includes(row.module) && !publicLogicals.has(row.module)) continue;
    const absList = row.rels.map((rel) => join(siteDir, rel));
    const existing = absList.filter((abs) => existsSync(abs));
    if (existing.length === 0) {
      stubKilledLive.push(`${row.module}:missing-detail-route`);
      continue;
    }
    const checkFiles = row.anyOf ? existing.slice(0, 1) : existing;
    for (const abs of checkFiles) {
      const src = readFileSync(abs, 'utf8');
      if (
        /getStaticPaths[\s\S]*?return\s*\[\s*\]/.test(src) ||
        /未接真实集合|避免硬编码/.test(src)
      ) {
        stubKilledLive.push(`${row.module}:${abs.slice(siteDir.length + 1).replace(/\\/g, '/')}`);
      }
    }
  }
  push(
    'enabled-module-detail-routes',
    stubKilledLive.length === 0,
    '已启用模块具备真实详情路由',
    stubKilledLive.length
      ? `缺失或 stub-kill：${stubKilledLive.slice(0, 6).join(', ')}`
      : '已启用模块详情路由可用',
  );

  // 扫描首页/关于 + components（堵住「文案丢组件」）
  const hardcodeScanRoots = [
    join(siteDir, 'src', 'pages', '[locale]', 'index.astro'),
    join(siteDir, 'src', 'pages', 'index.astro'),
    join(siteDir, 'src', 'pages', '[locale]', 'about.astro'),
  ].filter((p) => existsSync(p));
  const componentFiles = walkFiles(join(siteDir, 'src', 'components'), [
    '.astro',
    '.tsx',
    '.jsx',
  ]).slice(0, 80);
  const pagePaths = [...new Set([...hardcodeScanRoots, ...componentFiles])];

  let denseHits = 0;
  let monoHits = 0;
  const denseExamples = [];
  const monoExamples = [];
  // isZh ? … : …  以及 locale…startsWith('zh') ? … : …
  const bilingualRes = [
    /isZh\s*\?\s*(['"`])([\s\S]*?)\1\s*:\s*(['"`])([\s\S]*?)\3/g,
    /startsWith\(\s*['"]zh['"]\s*\)\s*\?\s*(['"`])([\s\S]*?)\1\s*:\s*(['"`])([\s\S]*?)\3/g,
  ];
  // 长中文单语字面量（≥28 字），排除插值/URL/chrome
  const monoZhRe = /(['"`])([\u4e00-\u9fff][^'"`]{27,})\1/g;
  const looksLikeCodeOrPath = (s) =>
    /\$\{|https?:\/\/|\/[a-z0-9_-]+\/|className|class=|import |from ['"]/i.test(s);

  for (const pagePath of pagePaths) {
    const raw = readFileSync(pagePath, 'utf8');
    for (const bilingualRe of bilingualRes) {
      bilingualRe.lastIndex = 0;
      let m;
      while ((m = bilingualRe.exec(raw)) !== null) {
        const a = String(m[2] || '').trim();
        const b = String(m[4] || '').trim();
        if (a.length < 24 && b.length < 24) continue;
        if (UI_CHROME_ALLOW_RE.test(a) && UI_CHROME_ALLOW_RE.test(b) && a.length < 40 && b.length < 40) {
          continue;
        }
        if (a.includes('${') || b.includes('${')) continue;
        denseHits += 1;
        if (denseExamples.length < 3) denseExamples.push(a.slice(0, 48));
      }
    }
    monoZhRe.lastIndex = 0;
    let mm;
    while ((mm = monoZhRe.exec(raw)) !== null) {
      const s = String(mm[2] || '').trim();
      if (looksLikeCodeOrPath(s)) continue;
      if (UI_CHROME_ALLOW_RE.test(s) && s.length < 40) continue;
      // 已计入双语分支的串不再重复计
      if (denseExamples.some((ex) => s.startsWith(ex) || ex.startsWith(s.slice(0, 24)))) continue;
      monoHits += 1;
      if (monoExamples.length < 3) monoExamples.push(s.slice(0, 48));
    }
  }
  push(
    'no-hardcoded-marketing-density',
    denseHits <= 2,
    '页面/组件无高密度硬编码营销双语文案',
    denseHits <= 2
      ? `检测到 ${denseHits} 处长双语串（允许少量 UI chrome；已扫 ${pagePaths.length} 个文件）`
      : `检测到 ${denseHits} 处疑似硬编码营销文案（例：${denseExamples.join(' / ')}），请迁入 seed/content_block`,
  );
  push(
    'no-hardcoded-monolingual-zh-density',
    monoHits <= 3,
    '页面/组件无高密度硬编码中文营销单语串',
    monoHits <= 3
      ? `检测到 ${monoHits} 处长中文字面量（≥28 字；允许少量）`
      : `检测到 ${monoHits} 处疑似硬编码中文文案（例：${monoExamples.join(' / ')}），请迁入 seed/content_block`,
  );

  const contractLogicals = new Set(
    collections.map((c) => String(c.logical || '').trim()).filter(Boolean),
  );
  const missingInContract = enabledModules.filter((id) => {
    // 导航集合由 syncNavigationSeeds 维护；功能开关 / 提交型可不在 public_read 契约里
    if (
      id === 'member_auth' ||
      id === 'inquiry' ||
      id === 'online_message' ||
      id === 'nav_menu' ||
      id === 'nav_menu_item'
    ) {
      return false;
    }
    if (contractLogicals.size === 0) return false;
    return !contractLogicals.has(id);
  });

  const productSeedExists = existsSync(join(siteDir, 'seed', 'product.json'));
  const productInModules = enabledModules.includes('product');
  const productInContract = contractLogicals.has('product');
  if (productSeedExists || productInModules || productInContract) {
    push(
      'product-triad-aligned',
      productSeedExists &&
        productInModules &&
        productInContract &&
        seedOrder.includes('product.json'),
      'product 模块三元组对齐（modules/contract/seed+manifest）',
      productSeedExists &&
        productInModules &&
        productInContract &&
        seedOrder.includes('product.json')
        ? 'product 已对齐'
        : `缺口：${!productInModules ? 'enabledModules ' : ''}${!productInContract ? 'contract ' : ''}${!productSeedExists ? 'seed ' : ''}${productSeedExists && !seedOrder.includes('product.json') ? 'manifest' : ''}`.trim(),
    );
  } else {
    push('product-triad-aligned', true, '未使用 product（跳过）', '站点未启用 product');
  }

  push(
    'modules-in-contract',
    missingInContract.length === 0 || contractLogicals.size === 0,
    'enabledModules 均可在契约中找到对应集合',
    missingInContract.length
      ? `契约缺失：${missingInContract.slice(0, 8).join(', ')}`
      : 'enabledModules 与契约对齐',
  );

  // Generic: any seed logical missing from contract → Deploy「缺失集合」; compile/deploy auto-reconcile
  const seedOnlyLogicals = listSeedCollectionDocs(siteDir)
    .map((s) => s.logical)
    .filter((logical) => logical && contractLogicals.size > 0 && !contractLogicals.has(logical));
  push(
    'seed-in-contract',
    seedOnlyLogicals.length === 0 || contractLogicals.size === 0,
    'seed/*.json 均可在契约中找到对应集合',
    seedOnlyLogicals.length
      ? `seed 孤儿集合：${seedOnlyLogicals.slice(0, 8).join(', ')} — 蓝图重编或部署 bootstrap/inject 会自动 reconcile（全站通用）`
      : 'seed 与契约对齐',
  );

  const passed = checks.filter((c) => c.ok).length;
  return {
    siteKey,
    score: checks.length ? Math.round((passed / checks.length) * 100) : 0,
    passed,
    total: checks.length,
    allPassed: passed === checks.length,
    checks,
  };
}

/**
 * 3. 上线前运营真伪排雷扫描器（检测残留的 example.com、测试电话、占位文案等，避免带着假数据上线）。
 */
export function scanLaunchReadiness(siteDir, siteKey) {
  const warnings = [];
  const seedDir = join(siteDir, 'seed');
  const seedFiles = walkFiles(seedDir, ['.json']);

  const checkText = (fileLabel, raw) => {
    if (/@example\.com|test@|demo@|your-?email@/i.test(raw)) {
      warnings.push({
        level: 'warning',
        file: fileLabel,
        title: '检测到演示占位邮箱（如 example.com）',
        suggestion: '请替换为企业/站点真实接收询盘的邮箱后再正式上线。',
      });
    }
    if (/\+1[\s-]?555[\s-]?\d{3,4}|123-456-7890|000-000-0000/.test(raw)) {
      warnings.push({
        level: 'warning',
        file: fileLabel,
        title: '检测到演示占位电话号码',
        suggestion: '请核实并更新为真实的联系电话或 WhatsApp 号码。',
      });
    }
    if (/Lorem ipsum|TBD|TODO:|待补充|占位文案/i.test(raw)) {
      warnings.push({
        level: 'warning',
        file: fileLabel,
        title: '检测到未替换的占位符文字',
        suggestion: '建议让 Agent 补齐真实业务文案后再灌入 CMS。',
      });
    }
  };

  for (const f of seedFiles) {
    const rel = f.slice(siteDir.length + 1).replace(/\\/g, '/');
    try {
      checkText(rel, readFileSync(f, 'utf8'));
    } catch {
      // ignore
    }
  }

  const cfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  if (existsSync(cfgPath)) {
    try {
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
      if (cfg.dataSource === 'mock') {
        warnings.push({
          level: 'info',
          file: 'src/data/site.config.json',
          title: '当前数据源仍为本地静态模式 (mock)',
          suggestion: '如希望通过后台 CMS 管理内容，请先 publishMode=cms（建表+inject）再发布；纯展示可 publishMode=static（同一 loader，改 seed 后重建）。',
        });
      }
    } catch {
      // ignore
    }
  }

  const navMenuPath = join(siteDir, 'seed', 'nav_menu.json');
  const navItemPath = join(siteDir, 'seed', 'nav_menu_item.json');
  if (!existsSync(navMenuPath) || !existsSync(navItemPath)) {
    warnings.push({
      level: 'warning',
      file: 'seed/nav_menu.json',
      title: '缺少导航 seed（nav_menu / nav_menu_item）',
      suggestion: '请重新编译蓝图或补齐 seed/nav_menu.json 与 seed/nav_menu_item.json（运行时导航唯一真源）后再上线。',
    });
  } else {
    const manPath = join(siteDir, 'seed', 'seed.manifest.json');
    if (existsSync(manPath)) {
      try {
        const man = JSON.parse(readFileSync(manPath, 'utf8'));
        const order = Array.isArray(man.seedOrder) ? man.seedOrder : [];
        if (!order.includes('nav_menu.json') || !order.includes('nav_menu_item.json')) {
          warnings.push({
            level: 'warning',
            file: 'seed/seed.manifest.json',
            title: 'seed.manifest 未纳入导航文件',
            suggestion: '请在 seedOrder 中于 company_info 之后加入 nav_menu.json 与 nav_menu_item.json。',
          });
        }
      } catch {
        // ignore
      }
    }
  }

  // CMS seed 就绪硬门禁：失败项记为 warning，阻塞 ready
  try {
    const cmsReady = auditSiteCmsReadiness(siteDir, siteKey);
    for (const c of cmsReady.checks || []) {
      if (c.ok) continue;
      warnings.push({
        level: 'warning',
        file: 'cms-readiness',
        title: c.title || c.id,
        suggestion: c.detail || '请按 webdesign_audit_cms_readiness 修复后再上线。',
      });
    }
  } catch (err) {
    warnings.push({
      level: 'warning',
      file: 'cms-readiness',
      title: 'CMS 就绪审计执行失败',
      suggestion: err instanceof Error ? err.message : String(err),
    });
  }

  return {
    ok: true,
    siteKey,
    ready: warnings.filter((w) => w.level === 'warning').length === 0,
    warningCount: warnings.filter((w) => w.level === 'warning').length,
    warnings,
  };
}
