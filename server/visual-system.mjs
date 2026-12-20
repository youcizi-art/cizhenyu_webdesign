/**
 * 确定性 UI 视觉编译引擎（借鉴 Hallmark tokens.css + OKLCH 感知色阶 + Emil Kowalski 缓动曲线）：
 * - 单主辅色 Hex 确定性推导 OKLCH 全色阶（带微妙色相倾向的纸张/墨水/1px 细线色）并 100% 映射 DaisyUI v5；
 * - 8 组双语商业字体配对（CDN 按需外链 + CJK 优雅回退）；
 * - 4 种表面肌理、3 种画布明暗模式（light / contrast-hero / dark）与 3 级版式破格度；
 * - 确定性写入 src/styles/brand-tokens.css、src/data/design-tokens.json，并确保 global.css 正确 @import。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** 8 组精选商业双语字体配对（CDN 按需加载，轻量零包体增加） */
export const FONT_PAIRING_PRESETS = [
  {
    id: 'swiss-technical',
    name: '精密工程 · Grotesk + Plex',
    tagline: '高清晰工程参数感，适合工业制造、硬件器件与 B2B 科技',
    displayFamily: '"Space Grotesk", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    bodyFamily: '"IBM Plex Sans", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Space+Grotesk:wght@500;600;700&display=swap',
    displayWeight: 600,
    displayTracking: '-0.028em',
    sampleHeading: 'Precision Engineering',
    sampleSub: '精密制造 · ±0.005mm',
  },
  {
    id: 'modern-flagship',
    name: '现代旗舰 · Plus Jakarta',
    tagline: 'Linear / Stripe 风格克制现代商业官网，通用于 SaaS 与企服',
    displayFamily: '"Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    bodyFamily: '"Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
    displayWeight: 700,
    displayTracking: '-0.025em',
    sampleHeading: 'Built for Scale',
    sampleSub: '现代商业旗舰体系',
  },
  {
    id: 'editorial-serif',
    name: '人文画报 · Fraunces 衬线',
    tagline: '出版级高定画报与深度内容调性，适合时尚、家居、媒体与博客',
    displayFamily: '"Fraunces", "Noto Serif SC", "Songti SC", Georgia, serif',
    bodyFamily: '"DM Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&display=swap',
    displayWeight: 600,
    displayTracking: '-0.02em',
    sampleHeading: 'Crafted by Hand',
    sampleSub: '当代美学与出版叙事',
  },
  {
    id: 'industrial-condensed',
    name: '硬朗重工 · Familjen Grotesk',
    tagline: '紧凑利落的工业铭牌字形，适合汽配、重工装备与五金建材',
    displayFamily: '"Familjen Grotesk", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    bodyFamily: '"Public Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Familjen+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500&family=Public+Sans:wght@400;500;600&display=swap',
    displayWeight: 700,
    displayTracking: '-0.024em',
    sampleHeading: 'Heavy Duty Systems',
    sampleSub: '硬核装备与全球交付',
  },
  {
    id: 'luxury-atelier',
    name: '高定奢雅 · Cormorant 细衬线',
    tagline: '优雅细衬线与宽阔呼吸留白，适合高定纺织、美妆、建筑设计',
    displayFamily: '"Cormorant Garamond", "Noto Serif SC", "Songti SC", Georgia, serif',
    bodyFamily: '"DM Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=DM+Sans:wght@400;500;600&display=swap',
    displayWeight: 600,
    displayTracking: '-0.015em',
    sampleHeading: 'Maison & Atelier',
    sampleSub: '高定质感与匠心工艺',
  },
  {
    id: 'clean-clinical',
    name: '洁净临床 · Outfit + Source',
    tagline: '高信任、低疲劳的柔和几何字体，适合医疗生命科学、评测与知识库',
    displayFamily: '"Outfit", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    bodyFamily: '"Source Sans 3", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Source+Sans+3:wght@400;500;600&display=swap',
    displayWeight: 600,
    displayTracking: '-0.02em',
    sampleHeading: 'Clinical Precision',
    sampleSub: '严谨合规 · 洁净可读',
  },
  {
    id: 'warm-organic',
    name: '自然有机 · Bricolage 暖感',
    tagline: '具人文温度的现代字体，适合新能源、食农溯源、环保包材与社区',
    displayFamily: '"Bricolage Grotesque", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    bodyFamily: '"DM Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, monospace',
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700&family=DM+Sans:wght@400;500;600&display=swap',
    displayWeight: 600,
    displayTracking: '-0.022em',
    sampleHeading: 'Sustainable Origin',
    sampleSub: '自然有机与可持续未来',
  },
  {
    id: 'system-native',
    name: '极速原生 · 零外链字体栈',
    tagline: '零网络字体延迟，适合极速静态页或内网环境',
    displayFamily: '"HarmonyOS Sans SC", "PingFang SC", "Segoe UI", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif',
    bodyFamily: '"HarmonyOS Sans SC", "PingFang SC", "Segoe UI", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif',
    monoFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    googleFontsUrl: '',
    displayWeight: 700,
    displayTracking: '-0.02em',
    sampleHeading: 'Instant Native',
    sampleSub: '零延迟原生系统排版',
  },
];

export const SURFACE_TEXTURE_PRESETS = [
  { id: 'clean', label: '纯净留白', desc: '克制干净的纸张表面，无底纹干扰' },
  { id: 'hairline-grid', label: '瑞士细线', desc: '1px 极细网格分割与建筑感边框' },
  { id: 'technical-dot', label: '工程点阵', desc: '微点阵背景肌理，强化精密科技感' },
  { id: 'editorial-grain', label: '纸张噪点', desc: '微妙胶片/画报颗粒质感，提升暖度' },
];

export const SURFACE_MODE_PRESETS = [
  { id: 'light', label: '明亮纸张', desc: '全站通透明亮；首屏可自由承载图集、视频或图文' },
  { id: 'adaptive', label: '明暗自由混排', desc: '不限制首屏形态，按内容自由组合深浅区块、满幅图集或视频' },
  { id: 'dark', label: '暗黑旗舰', desc: '全站深邃石墨暗色底，高对比质感' },
];

export const LAYOUT_VARIANCE_PRESETS = [
  { id: 'structured', label: '严谨规整', desc: '秩序感栅格，适合参数与工程站' },
  { id: 'balanced', label: '疏密均衡', desc: '标准商业节奏，不对称与规整交替' },
  { id: 'editorial', label: '先锋破格', desc: '大字号留白与非对称画报构图' },
];

export const PHOTO_TREATMENT_PRESETS = [
  { id: 'natural', label: '自然还原', desc: '保留真实色彩与 1px 精致内描边' },
  { id: 'tinted-subtle', label: '主题微调色', desc: '轻微融入品牌色调，消除网图割裂感' },
  { id: 'duotone', label: '双色调材质', desc: 'Hallmark 风格单色/双色调印刷质感' },
];

/** 解析字体配对预设（支持按 ID 或兼容旧 fontDisplay 字段回退） */
export function resolveFontPairing(fontPairingId = '', legacyDisplay = '', legacyBody = '') {
  const id = String(fontPairingId || '').trim();
  const matched = FONT_PAIRING_PRESETS.find((p) => p.id === id);
  if (matched) return matched;
  const disp = String(legacyDisplay || '').trim();
  if (disp && disp !== 'brand-sans') {
    const byName = FONT_PAIRING_PRESETS.find(
      (p) => p.displayFamily.toLowerCase().includes(disp.toLowerCase()),
    );
    if (byName) return byName;
    const body = String(legacyBody || '').trim();
    return {
      ...FONT_PAIRING_PRESETS[1],
      id: 'custom',
      name: disp,
      displayFamily: `"${disp.replace(/["']/g, '')}", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`,
      bodyFamily:
        body && body !== 'brand-sans'
          ? `"${body.replace(/["']/g, '')}", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`
          : FONT_PAIRING_PRESETS[1].bodyFamily,
    };
  }
  return FONT_PAIRING_PRESETS[0];
}

// ============================================================================
// 纯数学 sRGB Hex -> OKLCH 感知色阶转换引擎（零外部依赖）
// ============================================================================

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function parseHexToRgb01(hex, fallback = '#0f4c81') {
  let clean = String(hex || '').trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    clean = fallback.replace(/^#/, '');
  }
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** 将 Hex 转换为 OKLCH { l: 0..1, c: 0..0.4, h: 0..360 } */
export function hexToOklch(hex, fallback = '#0f4c81') {
  const [r, g, b] = parseHexToRgb01(hex, fallback).map(srgbToLinear);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(A * A + B * B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return {
    l: clamp(L, 0, 1),
    c: clamp(C, 0, 0.37),
    h: Number.isFinite(H) ? H : 250,
  };
}

function fmtOklch(l, c, h, alpha = null) {
  const lPct = `${(clamp(l, 0, 1) * 100).toFixed(2)}%`;
  const cVal = clamp(c, 0, 0.37).toFixed(4);
  const hVal = (((h % 360) + 360) % 360).toFixed(1);
  if (alpha !== null && alpha < 1) {
    return `oklch(${lPct} ${cVal} ${hVal} / ${alpha})`;
  }
  return `oklch(${lPct} ${cVal} ${hVal})`;
}

/** 根据背景亮度 L 自动推导安全高对比前景色 */
function contrastInkFor(oklch) {
  return oklch.l > 0.64
    ? fmtOklch(0.18, Math.min(0.025, oklch.c * 0.25), oklch.h)
    : fmtOklch(0.985, Math.min(0.006, oklch.c * 0.1), oklch.h);
}

/**
 * 根据蓝图主辅色与画布模式，推导完整 OKLCH 语义色盘（同时服务 DaisyUI v5 与 --wd-* 变量）。
 */
export function deriveOklchPalette(primaryHex, accentHex, surfaceMode = 'light') {
  const pri = hexToOklch(primaryHex, '#0f4c81');
  const acc = hexToOklch(accentHex, '#f59e0b');
  const hue = pri.c < 0.015 ? 250 : pri.h;
  const isDark = surfaceMode === 'dark';

  // 带微弱品牌色相倾向的中性纸张/墨水色阶，彻底摆脱死白 #ffffff 与死黑 #000000
  const paperTint = pri.c < 0.015 ? 0.003 : 0.006;
  const base100 = isDark ? fmtOklch(0.155, 0.016, hue) : fmtOklch(0.988, paperTint, hue);
  const base200 = isDark ? fmtOklch(0.195, 0.019, hue) : fmtOklch(0.962, paperTint * 1.4, hue);
  const base300 = isDark ? fmtOklch(0.255, 0.022, hue) : fmtOklch(0.918, paperTint * 1.8, hue);
  const baseContent = isDark ? fmtOklch(0.945, 0.008, hue) : fmtOklch(0.205, 0.02, hue);
  const mutedInk = isDark ? fmtOklch(0.71, 0.014, hue) : fmtOklch(0.47, 0.018, hue);
  const ruleColor = isDark ? fmtOklch(0.3, 0.02, hue) : fmtOklch(0.885, 0.011, hue);

  // 暗色模式下略微提亮过暗的主色，保证可识别度
  const priAdj = isDark && pri.l < 0.56 ? { ...pri, l: 0.64, c: Math.min(0.22, pri.c * 1.08) } : pri;
  const accAdj = isDark && acc.l < 0.58 ? { ...acc, l: 0.68 } : acc;

  const primary = fmtOklch(priAdj.l, priAdj.c, priAdj.h);
  const primaryContent = contrastInkFor(priAdj);
  const accent = fmtOklch(accAdj.l, accAdj.c, accAdj.h);
  const accentContent = contrastInkFor(accAdj);
  const secondary = fmtOklch(
    isDark ? 0.66 : clamp(pri.l + 0.1, 0.42, 0.62),
    Math.min(0.14, Math.max(0.05, pri.c * 0.65)),
    (hue + 24) % 360,
  );
  const secondaryContent = contrastInkFor({ l: isDark ? 0.66 : clamp(pri.l + 0.1, 0.42, 0.62), c: 0.08, h: hue });

  const neutral = isDark ? fmtOklch(0.24, 0.018, hue) : fmtOklch(0.22, 0.022, hue);
  const neutralContent = fmtOklch(0.97, 0.005, hue);

  // contrast-hero 专用深色首屏锚点变量
  const heroBg =
    surfaceMode === 'light'
      ? base100
      : fmtOklch(0.15, Math.min(0.026, paperTint * 3.5), hue);
  const heroSurface =
    surfaceMode === 'light'
      ? base200
      : fmtOklch(0.205, Math.min(0.03, paperTint * 4), hue);
  const heroInk = surfaceMode === 'light' ? baseContent : fmtOklch(0.965, 0.006, hue);
  const heroMuted = surfaceMode === 'light' ? mutedInk : fmtOklch(0.75, 0.015, hue);
  const heroRule = surfaceMode === 'light' ? ruleColor : fmtOklch(0.31, 0.022, hue);

  return {
    hue: Number(hue.toFixed(1)),
    isDark,
    base100,
    base200,
    base300,
    baseContent,
    mutedInk,
    ruleColor,
    primary,
    primaryContent,
    primaryWash: fmtOklch(isDark ? 0.24 : 0.955, Math.min(0.045, pri.c * 0.25), pri.h),
    secondary,
    secondaryContent,
    accent,
    accentContent,
    neutral,
    neutralContent,
    info: fmtOklch(isDark ? 0.72 : 0.58, 0.14, 240),
    success: fmtOklch(isDark ? 0.72 : 0.56, 0.14, 155),
    warning: fmtOklch(isDark ? 0.78 : 0.68, 0.15, 78),
    error: fmtOklch(isDark ? 0.68 : 0.56, 0.18, 25),
    heroBg,
    heroSurface,
    heroInk,
    heroMuted,
    heroRule,
  };
}

/** 根据 radius / density / motion 生成结构化 CSS 尺度 */
function deriveScaleTokens(vc) {
  const radiusMap = {
    sharp: { box: '0.25rem', field: '0.1875rem', selector: '0.1875rem', card: '4px', pill: '4px' },
    soft: { box: '0.875rem', field: '0.5rem', selector: '0.5rem', card: '14px', pill: '999px' },
    pill: { box: '1.5rem', field: '999px', selector: '999px', card: '24px', pill: '999px' },
  };
  const densityMap = {
    airy: { sectionPy: 'clamp(4.5rem, 8vw, 7rem)', cardPad: '2rem', container: '76rem', gap: '2rem' },
    balanced: { sectionPy: 'clamp(3.5rem, 6vw, 5.25rem)', cardPad: '1.5rem', container: '76rem', gap: '1.5rem' },
    compact: { sectionPy: 'clamp(2.5rem, 4.5vw, 3.75rem)', cardPad: '1.125rem', container: '80rem', gap: '1.125rem' },
  };
  const motionMap = {
    none: { durMicro: '0ms', durShort: '0ms', durLong: '0ms', pressScale: '1', hoverLift: '0px' },
    subtle: { durMicro: '140ms', durShort: '220ms', durLong: '380ms', pressScale: '0.985', hoverLift: '-2px' },
    moderate: { durMicro: '160ms', durShort: '260ms', durLong: '480ms', pressScale: '0.975', hoverLift: '-4px' },
  };
  return {
    radius: radiusMap[vc.radius] || radiusMap.soft,
    density: densityMap[vc.density] || densityMap.balanced,
    motion: motionMap[vc.motion] || motionMap.subtle,
  };
}

/** 生成表面肌理与照片材质 CSS */
function buildTextureAndPhotoCss(surfaceTexture, photoTreatment, palette) {
  const textureRules = {
    clean: `  --wd-surface-pattern: none;`,
    'hairline-grid': `  --wd-surface-pattern: linear-gradient(to right, ${palette.ruleColor} 1px, transparent 1px), linear-gradient(to bottom, ${palette.ruleColor} 1px, transparent 1px);
  --wd-surface-pattern-size: 48px 48px;`,
    'technical-dot': `  --wd-surface-pattern: radial-gradient(${palette.ruleColor} 1px, transparent 1px);
  --wd-surface-pattern-size: 20px 20px;`,
    'editorial-grain': `  --wd-surface-pattern: radial-gradient(color-mix(in oklab, var(--color-base-content) 6%, transparent) 0.75px, transparent 0.75px);
  --wd-surface-pattern-size: 14px 14px;`,
  };

  let photoCss = `/* 图像材质容器 ([data-wd-slot])：统一内描边与零溢出 */
[data-wd-slot] {
  position: relative;
  overflow: hidden;
  border-radius: var(--wd-radius-card);
  background: var(--color-base-200);
  outline: 1px solid color-mix(in oklab, var(--color-base-content) 9%, transparent);
  outline-offset: -1px;
}
[data-wd-slot] > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}`;

  if (photoTreatment === 'tinted-subtle') {
    photoCss += `
[data-wd-slot]::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(160deg, color-mix(in oklab, var(--color-primary) 10%, transparent), transparent 65%);
  mix-blend-mode: multiply;
}`;
  } else if (photoTreatment === 'duotone') {
    photoCss += `
[data-wd-slot] {
  isolation: isolate;
}
[data-wd-slot] > img {
  filter: grayscale(1) contrast(1.06);
  mix-blend-mode: multiply;
}
[data-wd-slot]::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: color-mix(in oklab, var(--color-primary) 32%, var(--color-base-100));
  mix-blend-mode: lighten;
}`;
  }

  return {
    textureVars: textureRules[surfaceTexture] || textureRules.clean,
    photoCss,
  };
}

/**
 * 确定性防趋同变体签（同一行业/站点类型下不同 siteKey 自动错开次级版式姿态）。
 */
export function computeVisualVariationCue(siteKey, siteType, vc) {
  const seedStr = `${siteKey}:${siteType}:${vc.heroLayout}:${vc.layoutVariance || 'balanced'}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash);
  const navStyles = ['edge-aligned hairline', 'minimal wordmark + single primary CTA', 'compact utility bar'];
  const featureRhythms = [
    'asymmetric 7/5 bento grid with 1px rules',
    'ruled feature ledger (horizontal rows with tabular metrics)',
    'alternating editorial split blocks with visual slots',
  ];
  const footerStyles = ['structured 4-column masthead', 'compact split brand + utility columns', 'minimal ruled directory'];

  return {
    seedHex: (idx % 0xffffff).toString(16).padStart(6, '0'),
    navStyle: navStyles[idx % navStyles.length],
    featureRhythm: featureRhythms[(idx >> 2) % featureRhythms.length],
    footerStyle: footerStyles[(idx >> 4) % footerStyles.length],
  };
}

/**
 * 编译并确定性写入站点视觉样式资产：
 * 1) src/styles/brand-tokens.css（OKLCH DaisyUI v5 主题 + Tailwind v4 @theme + 肌理 + 缓动 + 图像滤镜）
 * 2) src/data/design-tokens.json（供 BaseLayout / 前端组件 / 体检器同源读取，含 googleFontsUrl）
 * 3) 自动确保 src/styles/global.css 在顶部引入 ./brand-tokens.css
 */
export function compileVisualSystemIntoSite(siteDir, bp, vc) {
  const fontPairing = resolveFontPairing(vc.fontPairing, vc.fontDisplay, vc.fontBody);
  const rawMode = String(bp.surfaceMode || 'light');
  const surfaceMode =
    rawMode === 'dark' ? 'dark' : rawMode === 'adaptive' || rawMode === 'contrast-hero' ? 'adaptive' : 'light';
  const surfaceTexture = String(vc.surfaceTexture || 'clean');
  const photoTreatment = String(vc.photoTreatment || 'tinted-subtle');
  const palette = deriveOklchPalette(bp.primaryColor, bp.accentColor, surfaceMode);
  const scales = deriveScaleTokens(vc);
  const { textureVars, photoCss } = buildTextureAndPhotoCss(surfaceTexture, photoTreatment, palette);
  const variation = computeVisualVariationCue(bp.siteKey || 'site', bp.siteType || 'b2b', vc);

  const brandTokensCss = `/* WebDesign Studio Visual Stamp — auto-compiled by blueprint-compiler (OKLCH + DaisyUI v5)
 * theme: brand · surface: ${surfaceMode} · texture: ${surfaceTexture} · font: ${fontPairing.id}
 * density: ${vc.density} · radius: ${vc.radius} · motion: ${vc.motion} · variance: ${vc.layoutVariance || 'balanced'} · photo: ${photoTreatment} · seed: ${variation.seedHex}
 */

@plugin "daisyui/theme" {
  name: "brand";
  default: true;
  prefersdark: ${palette.isDark ? 'true' : 'false'};
  color-scheme: ${palette.isDark ? 'dark' : 'light'};
  --color-base-100: ${palette.base100};
  --color-base-200: ${palette.base200};
  --color-base-300: ${palette.base300};
  --color-base-content: ${palette.baseContent};
  --color-primary: ${palette.primary};
  --color-primary-content: ${palette.primaryContent};
  --color-secondary: ${palette.secondary};
  --color-secondary-content: ${palette.secondaryContent};
  --color-accent: ${palette.accent};
  --color-accent-content: ${palette.accentContent};
  --color-neutral: ${palette.neutral};
  --color-neutral-content: ${palette.neutralContent};
  --color-info: ${palette.info};
  --color-success: ${palette.success};
  --color-warning: ${palette.warning};
  --color-error: ${palette.error};
  --radius-selector: ${scales.radius.selector};
  --radius-field: ${scales.radius.field};
  --radius-box: ${scales.radius.box};
  --border: 1px;
  --depth: 0;
  --noise: 0;
}

:root {
  --font-display: ${fontPairing.displayFamily};
  --font-body: ${fontPairing.bodyFamily};
  --font-mono: ${fontPairing.monoFamily};
  --wd-display-weight: ${fontPairing.displayWeight};
  --wd-display-tracking: ${fontPairing.displayTracking};
  --wd-muted: ${palette.mutedInk};
  --wd-rule: ${palette.ruleColor};
  --wd-primary-wash: ${palette.primaryWash};
  --wd-hero-bg: ${palette.heroBg};
  --wd-hero-surface: ${palette.heroSurface};
  --wd-hero-ink: ${palette.heroInk};
  --wd-hero-muted: ${palette.heroMuted};
  --wd-hero-rule: ${palette.heroRule};
  --wd-radius-card: ${scales.radius.card};
  --wd-radius-pill: ${scales.radius.pill};
  --wd-section-py: ${scales.density.sectionPy};
  --wd-card-pad: ${scales.density.cardPad};
  --wd-container: ${scales.density.container};
  --wd-gap: ${scales.density.gap};
  /* Emil Kowalski 级物理缓动曲线与微交互时长（仅限 transform / opacity / colors） */
  --wd-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --wd-ease-snappy: cubic-bezier(0.2, 0, 0, 1);
  --wd-dur-micro: ${scales.motion.durMicro};
  --wd-dur-short: ${scales.motion.durShort};
  --wd-dur-long: ${scales.motion.durLong};
  --wd-press-scale: ${scales.motion.pressScale};
  --wd-hover-lift: ${scales.motion.hoverLift};
${textureVars}
}

@layer base {
  html, body {
    overflow-x: clip;
  }
  body {
    font-family: var(--font-body);
    background-color: var(--color-base-100);
    color: var(--color-base-content);
    text-rendering: optimizeLegibility;
  }
  h1, h2, h3, .font-display {
    font-family: var(--font-display);
    font-weight: var(--wd-display-weight);
    letter-spacing: var(--wd-display-tracking);
    text-wrap: balance;
    overflow-wrap: break-word;
    min-width: 0;
  }
  p {
    text-wrap: pretty;
  }
  .tabular-nums, .num, td[data-num] {
    font-variant-numeric: tabular-nums;
  }
  .btn {
    transition: transform var(--wd-dur-micro) var(--wd-ease-out), background-color var(--wd-dur-micro) var(--wd-ease-out), border-color var(--wd-dur-micro) var(--wd-ease-out), box-shadow var(--wd-dur-micro) var(--wd-ease-out);
  }
  .btn:active:not(:disabled) {
    transform: scale(var(--wd-press-scale));
  }
}

/* 表面肌理与首屏深浅锚点实用类 */
.wd-surface-texture {
  background-image: var(--wd-surface-pattern);
  background-size: var(--wd-surface-pattern-size, 32px 32px);
}
.wd-hero-surface {
  background-color: var(--wd-hero-bg);
  color: var(--wd-hero-ink);
}
.wd-card-interactive {
  transition: transform var(--wd-dur-short) var(--wd-ease-out), border-color var(--wd-dur-short) var(--wd-ease-out), box-shadow var(--wd-dur-short) var(--wd-ease-out);
}
.wd-card-interactive:hover {
  transform: translateY(var(--wd-hover-lift));
}

${photoCss}
`;

  const stylesDir = join(siteDir, 'src', 'styles');
  mkdirSync(stylesDir, { recursive: true });
  const brandTokensPath = join(stylesDir, 'brand-tokens.css');
  writeFileSync(brandTokensPath, brandTokensCss, 'utf8');

  // 自动在 global.css 中挂载 @import "./brand-tokens.css";（位于 @import "tailwindcss"; 之后）
  const globalCssPath = join(stylesDir, 'global.css');
  if (existsSync(globalCssPath)) {
    const rawGlobal = readFileSync(globalCssPath, 'utf8');
    if (!/brand-tokens\.css/.test(rawGlobal)) {
      const updated = rawGlobal.replace(
        /(@import\s+["']tailwindcss["'];?)/,
        '$1\n@import "./brand-tokens.css";',
      );
      writeFileSync(
        globalCssPath,
        updated === rawGlobal ? `@import "./brand-tokens.css";\n${rawGlobal}` : updated,
        'utf8',
      );
    }
  }

  // 同步写入 src/data/design-tokens.json（彻底激活该文件，供 BaseLayout 外链字体与体检同源消费）
  const designTokensObj = {
    version: 2,
    themeName: 'brand',
    primaryColor: bp.primaryColor,
    accentColor: bp.accentColor,
    surfaceMode,
    surfaceTexture,
    photoTreatment,
    fontPairing: fontPairing.id,
    fontDisplay: fontPairing.displayFamily,
    fontBody: fontPairing.bodyFamily,
    fontMono: fontPairing.monoFamily,
    googleFontsUrl: fontPairing.googleFontsUrl,
    density: vc.density,
    radius: vc.radius,
    motion: vc.motion,
    heroLayout: vc.heroLayout,
    imagery: vc.imagery,
    layoutVariance: vc.layoutVariance || 'balanced',
    variationSeed: variation,
  };
  const designTokensPath = join(siteDir, 'src', 'data', 'design-tokens.json');
  mkdirSync(resolve(designTokensPath, '..'), { recursive: true });
  writeFileSync(designTokensPath, `${JSON.stringify(designTokensObj, null, 2)}\n`, 'utf8');

  return {
    brandTokensPath: 'src/styles/brand-tokens.css',
    designTokensPath: 'src/data/design-tokens.json',
    fontPairing,
    palette,
    variation,
    surfaceMode,
  };
}
