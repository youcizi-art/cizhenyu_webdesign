/**
 * 真浏览器渲染级 UI 视觉门禁（Hallmark + Taste-inspired geometry，自研实现）：
 * - 对运行中的 Astro 本地预览 URL 执行 1280×800（桌面）与 390×844（移动）真实视口巡检；
 * - 实测首屏折叠线、等边距、边缘文字、大空白、裂图、重复图、窄屏重叠、水平溢出、对比度与字号张力；
 * - 自动按需探测本机可用的 playwright / puppeteer 引擎与系统 Chrome/Edge，缺失时优雅降级不阻断静态审计。
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

function detectSystemChromePath() {
  const envBin = process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || '';
  if (envBin && existsSync(envBin)) return envBin;
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((p) => existsSync(p)) || '';
}

async function resolveBrowserDriver() {
  const roots = [process.cwd()];
  for (const root of roots) {
    for (const pkg of ['playwright', 'playwright-core', 'puppeteer', 'puppeteer-core']) {
      try {
        const req = createRequire(join(root, 'noop.js'));
        const resolved = req.resolve(pkg);
        const mod = await import(pathToFileURL(resolved).href);
        return { kind: pkg.startsWith('playwright') ? 'playwright' : 'puppeteer', pkg, mod: mod.default || mod };
      } catch {
        // continue
      }
    }
  }
  return null;
}

/**
 * 在浏览器上下文中运行的渲染采样函数（无外部依赖，纯 DOM + getComputedStyle）。
 */
function browserEvaluateAudit() {
  const parseRgba = (str) => {
    const m = String(str || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  };
  const relLum = (r, g, b) => {
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const contrastRatio = (fg, bg) => {
    const l1 = relLum(fg[0], fg[1], fg[2]);
    const l2 = relLum(bg[0], bg[1], bg[2]);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const effectiveBg = (el) => {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const c = parseRgba(getComputedStyle(cur).backgroundColor);
      if (c && c[3] > 0.1) return c;
      cur = cur.parentElement;
    }
    return [255, 255, 255, 1];
  };

  const docW = document.documentElement.scrollWidth;
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;
  const h1 = document.querySelector('h1');
  const bodySize = parseFloat(getComputedStyle(document.body).fontSize) || 16;
  const h1Size = h1 ? parseFloat(getComputedStyle(h1).fontSize) || 0 : 0;
  const h1Rect = h1 ? h1.getBoundingClientRect() : null;

  const firstSection = document.querySelector('main section') || document.querySelector('section') || document.body;
  const primaryCta = firstSection
    ? firstSection.querySelector('a.btn-primary, button.btn-primary, a[class*="btn"], button[type="submit"], a[href]')
    : null;
  const ctaRect = primaryCta ? primaryCta.getBoundingClientRect() : null;

  // 采样核心元素真实计算样式对比度
  const contrastSamples = [];
  const probe = (name, el, minRatio) => {
    if (!el) return;
    const fg = parseRgba(getComputedStyle(el).color);
    const bg = effectiveBg(el);
    if (!fg || !bg) return;
    const ratio = Number(contrastRatio(fg, bg).toFixed(2));
    contrastSamples.push({ name, ratio, minRatio, ok: ratio >= minRatio });
  };
  probe('body', document.body, 4.5);
  probe('h1', h1, 3.0);
  probe('primary-cta', primaryCta, 3.0);

  const brokenImgs = [];
  const imgSrcCounts = new Map();
  for (const img of Array.from(document.querySelectorAll('img'))) {
    const src = img.getAttribute('src') || '';
    if (!img.complete || img.naturalWidth === 0) {
      brokenImgs.push(src || '(empty src)');
    }
    if (src && !src.startsWith('data:')) {
      imgSrcCounts.set(src, (imgSrcCounts.get(src) || 0) + 1);
    }
  }
  const repeatedImgs = [...imgSrcCounts.entries()]
    .filter(([, n]) => n >= 2)
    .map(([src, n]) => `${src}×${n}`)
    .slice(0, 4);

  // Equal edges / off-centre: compare main content left/right inset at desktop widths
  const main =
    document.querySelector('main') ||
    document.querySelector('[data-wd-main]') ||
    document.querySelector('header + *') ||
    document.body;
  const mainRect = main.getBoundingClientRect();
  const leftInset = Math.max(0, Math.round(mainRect.left));
  const rightInset = Math.max(0, Math.round(viewW - mainRect.right));
  const edgeDelta = Math.abs(leftInset - rightInset);
  const edgesOk = viewW < 700 || edgeDelta <= 48;

  // Edge text: any visible text node box within 12px of viewport edge
  let edgeTextHits = 0;
  const edgeLimit = 12;
  for (const el of Array.from(document.querySelectorAll('h1, h2, h3, p, a, button, li, figcaption'))) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    if (r.bottom < 0 || r.top > viewH) continue;
    if (r.left < edgeLimit || r.right > viewW - edgeLimit) edgeTextHits += 1;
    if (edgeTextHits >= 6) break;
  }
  const edgeTextOk = edgeTextHits === 0;

  // Blank gap: tall empty stretch in first viewport (hero should not be half void)
  let blankGapPx = 0;
  if (firstSection) {
    const sr = firstSection.getBoundingClientRect();
    const kids = Array.from(firstSection.children).filter((c) => {
      const r = c.getBoundingClientRect();
      return r.height > 8 && r.width > 8;
    });
    let covered = 0;
    for (const c of kids) {
      const r = c.getBoundingClientRect();
      const top = Math.max(r.top, 0);
      const bot = Math.min(r.bottom, viewH);
      if (bot > top) covered += bot - top;
    }
    const sectionVisible = Math.min(sr.bottom, viewH) - Math.max(sr.top, 0);
    blankGapPx = Math.max(0, Math.round(sectionVisible - covered));
  }
  const blankGapOk = blankGapPx < Math.round(viewH * 0.45);

  // Mobile collide: overlapping interactive boxes
  let collideCount = 0;
  if (viewW <= 430) {
    const taps = Array.from(
      document.querySelectorAll('a, button, [role="button"], input, textarea, select'),
    ).slice(0, 40);
    const boxes = taps
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < viewH);
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap =
          a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
        if (overlap) collideCount += 1;
        if (collideCount >= 3) break;
      }
      if (collideCount >= 3) break;
    }
  }
  const collideOk = collideCount === 0;

  return {
    overflowX: docW > viewW + 2,
    scrollWidth: docW,
    innerWidth: viewW,
    innerHeight: viewH,
    h1Text: h1 ? (h1.textContent || '').trim().slice(0, 60) : '',
    h1Size,
    bodySize,
    typeRatio: bodySize > 0 ? Number((h1Size / bodySize).toFixed(2)) : 0,
    heroAboveFold: Boolean(
      h1Rect && h1Rect.height > 0 && h1Rect.bottom <= viewH + 24 && (!ctaRect || ctaRect.bottom <= viewH + 40),
    ),
    h1Bottom: h1Rect ? Math.round(h1Rect.bottom) : null,
    ctaBottom: ctaRect ? Math.round(ctaRect.bottom) : null,
    contrastSamples,
    brokenImgs,
    repeatedImgs,
    leftInset,
    rightInset,
    edgeDelta,
    edgesOk,
    edgeTextHits,
    edgeTextOk,
    blankGapPx,
    blankGapOk,
    collideCount,
    collideOk,
  };
}

/**
 * 运行真浏览器渲染门禁并返回标准化 check 列表。
 */
export async function runBrowserRenderAudit(previewUrl) {
  const url = String(previewUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    return {
      available: false,
      reason: '未提供有效的本地预览 URL（请先启动站点预览）',
      checks: [],
    };
  }

  const driver = await resolveBrowserDriver();
  if (!driver) {
    return {
      available: false,
      reason: '当前环境未安装 playwright / puppeteer-core，已跳过真浏览器渲染层（静态审计已照常完成）',
      checks: [],
    };
  }

  let browser = null;
  try {
    const executablePath = detectSystemChromePath();
    if (driver.kind === 'playwright') {
      browser = await driver.mod.chromium.launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
      });
    } else {
      browser = await driver.mod.launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
    }

    const page = await browser.newPage();
    if (driver.kind === 'playwright') {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
    } else {
      await page.setViewport({ width: 1280, height: 800 });
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 15000 });
    }
    const desktop = await page.evaluate(browserEvaluateAudit);

    if (driver.kind === 'playwright') {
      await page.setViewportSize({ width: 390, height: 844 });
    } else {
      await page.setViewport({ width: 390, height: 844 });
    }
    await new Promise((r) => setTimeout(r, 200));
    const mobile = await page.evaluate(browserEvaluateAudit);

    const contrastFails = (desktop.contrastSamples || []).filter((s) => !s.ok);
    const checks = [
      {
        id: 'render-hero-above-fold',
        ok: desktop.heroAboveFold,
        title: '真机首屏折叠线（1280×800 不滚动完整可见 H1 与主 CTA）',
        detail: desktop.heroAboveFold
          ? `首屏构图紧凑：H1 底部 ${desktop.h1Bottom}px，主 CTA 底部 ${desktop.ctaBottom ?? '-'}px`
          : `首屏超出 800px 折叠线（H1 底部 ${desktop.h1Bottom}px，CTA 底部 ${desktop.ctaBottom ?? '-'}px），请收紧首屏高度`,
        tier: 'floor',
      },
      {
        id: 'render-no-overflow-desktop',
        ok: !desktop.overflowX,
        title: '真机桌面端零水平溢出（1280px）',
        detail: !desktop.overflowX
          ? `scrollWidth ${desktop.scrollWidth}px <= ${desktop.innerWidth}px`
          : `检测到横向溢出：scrollWidth ${desktop.scrollWidth}px > ${desktop.innerWidth}px`,
        tier: 'floor',
      },
      {
        id: 'render-no-overflow-mobile',
        ok: !mobile.overflowX,
        title: '真机移动端零水平溢出（390px）',
        detail: !mobile.overflowX
          ? `scrollWidth ${mobile.scrollWidth}px <= ${mobile.innerWidth}px`
          : `手机端横向溢出：scrollWidth ${mobile.scrollWidth}px > ${mobile.innerWidth}px`,
        tier: 'floor',
      },
      {
        id: 'render-text-contrast',
        ok: contrastFails.length === 0,
        title: '真机计算样式文字对比度（WCAG AA）',
        detail:
          contrastFails.length === 0
            ? `抽检 ${desktop.contrastSamples.map((s) => `${s.name}:${s.ratio}`).join(' · ')} 全部达标`
            : `对比度不足：${contrastFails.map((s) => `${s.name}(${s.ratio} < ${s.minRatio})`).join('、')}`,
        tier: 'floor',
      },
      {
        id: 'render-zero-broken-images',
        ok: desktop.brokenImgs.length === 0,
        title: '真机图片解码校验（零裂图）',
        detail:
          desktop.brokenImgs.length === 0
            ? '页面全部 <img> 元素均已成功解码渲染'
            : `存在加载失败图片：${desktop.brokenImgs.slice(0, 4).join('、')}`,
        tier: 'floor',
      },
      {
        id: 'render-type-hierarchy',
        ok: desktop.typeRatio >= 1.8,
        title: '真机字号层级张力（H1 / Body >= 1.8x）',
        detail:
          desktop.typeRatio >= 1.8
            ? `H1 ${desktop.h1Size}px / Body ${desktop.bodySize}px（比例 ${desktop.typeRatio}x），层次分明`
            : `字号层级偏扁平：H1 ${desktop.h1Size}px / Body ${desktop.bodySize}px（${desktop.typeRatio}x < 1.8x）`,
        tier: 'reflex',
      },
      {
        id: 'render-equal-edges',
        ok: desktop.edgesOk,
        title: '真机等边距（主栏左右 inset 差 ≤48px @1280）',
        detail: desktop.edgesOk
          ? `左 ${desktop.leftInset}px · 右 ${desktop.rightInset}px（Δ ${desktop.edgeDelta}px）`
          : `主栏偏置：左 ${desktop.leftInset}px / 右 ${desktop.rightInset}px（Δ ${desktop.edgeDelta}px > 48）— 对齐内容边或栅格`,
        tier: 'floor',
      },
      {
        id: 'render-edge-text',
        ok: desktop.edgeTextOk && mobile.edgeTextOk,
        title: '真机边缘文字安全距（≥12px）',
        detail:
          desktop.edgeTextOk && mobile.edgeTextOk
            ? '桌面与手机均无贴边文字'
            : `贴边文字命中：桌面 ${desktop.edgeTextHits} · 手机 ${mobile.edgeTextHits}`,
        tier: 'floor',
      },
      {
        id: 'render-blank-gap',
        ok: desktop.blankGapOk,
        title: '真机首屏大空白控制（空白 < 45% 视口）',
        detail: desktop.blankGapOk
          ? `首屏估算空白 ${desktop.blankGapPx}px`
          : `首屏空白约 ${desktop.blankGapPx}px（≥45% 视口）— 收紧 Hero 或补真实视觉锚点`,
        tier: 'reflex',
      },
      {
        id: 'render-photo-repeat',
        ok: (desktop.repeatedImgs || []).length === 0,
        title: '真机摄影不重复（同一 src 不复用）',
        detail:
          (desktop.repeatedImgs || []).length === 0
            ? '未检测到重复图片 src'
            : `重复图：${desktop.repeatedImgs.join('、')}`,
        tier: 'reflex',
      },
      {
        id: 'render-mobile-collide',
        ok: mobile.collideOk,
        title: '真机窄屏可点区域无重叠（390）',
        detail: mobile.collideOk
          ? '手机视口交互元素无重叠'
          : `检测到约 ${mobile.collideCount} 处可点区域重叠 — 调整间距或堆叠顺序`,
        tier: 'floor',
      },
    ];

    return {
      available: true,
      driver: driver.pkg,
      url,
      desktop,
      mobile,
      checks,
    };
  } catch (err) {
    return {
      available: false,
      reason: `真浏览器渲染巡检执行失败：${err instanceof Error ? err.message : String(err)}`,
      checks: [],
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
