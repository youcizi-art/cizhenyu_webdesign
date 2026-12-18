/**
 * 确定性 UI 审美体检器、零 Key 参考站点结构/色板提取器、以及上线前假数据排雷扫描器。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readTemplateManifest } from './template-registry.mjs';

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
 * 1. UI 审美与反“AI 廉价味”确定性静态体检器（供 MCP `webdesign_audit_ui_quality` 调用）。
 */
export function auditSiteUiQuality(siteDir, siteKey) {
  const astroFiles = walkFiles(join(siteDir, 'src'), ['.astro', '.tsx']);
  const checks = [];
  const push = (id, ok, title, detail) => checks.push({ id, ok: Boolean(ok), title, detail });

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

  for (const file of astroFiles) {
    const rel = file.slice(siteDir.length + 1).replace(/\\/g, '/');
    const raw = readFileSync(file, 'utf8');
    if (emojiRe.test(raw)) emojiHits.push(rel);
    if (neonRe.test(raw)) neonHits.push(rel);
    if (/\b(?:sm:|md:|lg:)/.test(raw)) responsiveCount += 1;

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
  );

  push(
    'no-ai-slop-gradient',
    neonHits.length === 0,
    '克制商业色板（严禁紫粉霓虹渐变俗套）',
    neonHits.length === 0
      ? '色彩克制，未检测到廉价高饱和紫粉渐变'
      : `检测到高饱和俗套渐变：${neonHits.slice(0, 4).join(', ')}`,
  );

  push(
    'zero-broken-images',
    brokenImages.length === 0,
    '零裂图校验（所有本地图片路径真实存在）',
    brokenImages.length === 0
      ? '所有本地图片引用均已核验存在'
      : `存在可能裂图的缺失文件：${brokenImages.slice(0, 5).join('；')}`,
  );

  push(
    'responsive-coverage',
    astroFiles.length === 0 || responsiveCount >= Math.min(3, astroFiles.length),
    '移动端与多端响应式断点覆盖',
    `共 ${responsiveCount}/${astroFiles.length} 个页面/组件使用了 sm:/md:/lg: 响应式布局`,
  );

  const cssPath = join(siteDir, 'src', 'styles', 'global.css');
  const cssRaw = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';
  const hasThemeBlock = /@plugin\s+["']daisyui\/theme["']|--color-primary/.test(cssRaw);
  push(
    'brand-theme-tokens',
    hasThemeBlock,
    '全局品牌主题 Token 定制 (global.css)',
    hasThemeBlock
      ? '已在 global.css 中配置品牌主题变量，避免散落硬编码色值'
      : '建议在 src/styles/global.css 中通过 @plugin "daisyui/theme" 声明统一品牌主辅色',
  );

  // 5) 导航栏零 404 路由完整性检查（兼容多语种 [locale] 与单页/单语种根路由及 #anchor）
  const tplManifest = readTemplateManifest(siteDir);
  const auditRules = tplManifest?.auditRules || {};
  const missingRoutes = [];
  const siteCfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  if (existsSync(siteCfgPath)) {
    try {
      const cfg = JSON.parse(readFileSync(siteCfgPath, 'utf8'));
      const navs = Array.isArray(cfg?.navigation) ? cfg.navigation : [];
      for (const item of navs) {
        const rawHref = String(item?.href || '').trim();
        if (!rawHref || rawHref.startsWith('#') || /^https?:\/\//i.test(rawHref)) continue;
        const href = rawHref.split('#')[0].split('?')[0].replace(/^\/+|\/+$/g, '');
        if (!href) continue;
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
    } catch {
      // ignore
    }
  }
  push(
    'zero-404-nav-routes',
    missingRoutes.length === 0,
    '导航栏目零 404 路由完整性校验',
    missingRoutes.length === 0
      ? 'site.config.json 中全部导航栏目均已具备对应页面路由，无 404 死链'
      : `以下导航栏目缺失对应页面文件导致 404：${missingRoutes.join('、')}，请立即在 src/pages/ 下补齐`,
  );

  // 5.5) 导航 seed 与 site.config.navigation 同源
  const navMenuSeed = join(siteDir, 'seed', 'nav_menu.json');
  const navItemSeed = join(siteDir, 'seed', 'nav_menu_item.json');
  const hasNavSeeds = existsSync(navMenuSeed) && existsSync(navItemSeed);
  let navSeedAligned = hasNavSeeds;
  let navSeedDetail = hasNavSeeds
    ? 'seed/nav_menu.json 与 nav_menu_item.json 已存在'
    : '缺少 seed/nav_menu.json 或 seed/nav_menu_item.json';
  if (hasNavSeeds) {
    try {
      const cfg = existsSync(siteCfgPath)
        ? JSON.parse(readFileSync(siteCfgPath, 'utf8'))
        : {};
      const navs = Array.isArray(cfg?.navigation) ? cfg.navigation : [];
      const itemSeed = JSON.parse(readFileSync(navItemSeed, 'utf8'));
      const seedItems = Array.isArray(itemSeed?.items) ? itemSeed.items : [];
      const seedHrefs = new Set();
      for (const row of seedItems) {
        const locales = row?.locales && typeof row.locales === 'object' ? row.locales : {};
        for (const loc of Object.values(locales)) {
          const href = String(loc?.href || '').trim();
          if (href) seedHrefs.add(href);
        }
      }
      const missingInSeed = [];
      for (const item of navs) {
        const href = String(item?.href || '').trim();
        if (!href || href.startsWith('#') || /^https?:\/\//i.test(href)) continue;
        if (!seedHrefs.has(href) && !seedHrefs.has(href.replace(/\/$/, '') || '/')) {
          missingInSeed.push(href);
        }
      }
      if (missingInSeed.length) {
        navSeedAligned = false;
        navSeedDetail = `site.config.navigation 有链接未出现在 seed/nav_menu_item.json：${missingInSeed.join('、')}`;
      } else {
        navSeedDetail = `导航 seed 与 site.config.navigation 对齐（${navs.length} 项）`;
      }
    } catch (e) {
      navSeedAligned = false;
      navSeedDetail = `导航 seed 解析失败：${e instanceof Error ? e.message : String(e)}`;
    }
  }
  push('nav-seed-aligned', navSeedAligned, '导航 seed 与配置同源', navSeedDetail);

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
    /Industrial OEM & Precision Engineering|工业级精密工程与 OEM 制造|PrecisionTech Solutions|精工智测科技|FlowPulse 脉动|FlowPulse Launch|Signal & Craft|BenchMark Pick|BenchMark 严选评测|PulseWire Briefing|PulseWire 行业脉搏|ClearDocs Knowledge Hub|ClearDocs 知识库|CraftCircle Forum|CraftCircle 创客|Custom Studio Site|AeroDesk Pro X1|FlexRise Lite S2/;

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
  push(
    'homepage-rich-sections',
    sectionCount >= minSections && !hasStarterPlaceholder,
    `首页商业级重构与模板演示数据清零（≥ ${minSections} 章节且零占位品牌）`,
    sectionCount >= minSections && !hasStarterPlaceholder
      ? `首页包含 ${sectionCount} 个章节，且已彻底清除模板演示品牌数据`
      : hasStarterPlaceholder
        ? `检测到仍残留未替换的模板演示品牌/占位数据（${demoHits.slice(0, 4).join('、')}），禁止直接以模板交差，必须按用户站点主题全面重写源码与 seed/*.json`
        : `当前首页仅 ${sectionCount} 个章节，请按站点蓝图与 ui-ux-design-system 完善首页结构`,
  );

  if (auditRules.requireSponsoredRel) {
    const hasSponsored = astroFiles.some((f) => /rel=["'][^"']*sponsored/i.test(readFileSync(f, 'utf8')));
    push(
      'affiliate-sponsored-rel',
      hasSponsored,
      '联盟外链合规属性 (rel="sponsored nofollow")',
      hasSponsored
        ? '已检测到规范的 rel="sponsored" 外链属性'
        : '联盟营销站外链 CTA 必须包含 rel="sponsored nofollow noopener"',
    );
  }

  const passed = checks.filter((c) => c.ok).length;
  return {
    siteKey,
    score: Math.round((passed / checks.length) * 100),
    passed,
    total: checks.length,
    allPassed: passed === checks.length,
    checks,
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

  return {
    ok: true,
    url: urlStr,
    title,
    description: metaDesc,
    navItems: navLinks,
    h1: extractTags('h1', 3),
    h2: extractTags('h2', 12),
    topColors,
    fonts,
    note: '以上为参考站点公开结构与视觉信号摘要；请借鉴其布局节奏与美学层次，严禁照抄品牌商标与版权图片。',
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
          suggestion: '如希望通过后台 CMS 管理内容，请先执行「由 Agent 建表并切 CMS」再发布上线；纯静态展示站可直接发布。',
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
      suggestion: '请重新编译蓝图或补齐 seed/nav_menu.json 与 seed/nav_menu_item.json，保证与 site.config.navigation 同源后再上线。',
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

  return {
    ok: true,
    siteKey,
    ready: warnings.filter((w) => w.level === 'warning').length === 0,
    warningCount: warnings.filter((w) => w.level === 'warning').length,
    warnings,
  };
}
