/**
 * 灵感风格包（inspired by awesome-design-md 类 DESIGN.md 语汇）：
 * 只映射到本工程 visualContract / 主辅色 / surfaceMode，不 vendoring 第三方原文，
 * 不使用专有字体与商标资产。CMS 发布走 workers SSR，与风格包无关。
 */
import { resolveFontPairing } from './visual-system.mjs';

/** @typedef {'b2b'|'landing'|'blog'|'news'|'affiliate'|'qa'|'forum'|'custom'|string} SiteTypeId */

/**
 * @typedef {object} StylePack
 * @property {string} id
 * @property {string} name
 * @property {string} tagline
 * @property {string} inspiredBy 公开灵感来源标签（非官方授权）
 * @property {string[]} siteTypes 适用站点类型；空 = 通用
 * @property {string} primaryColor
 * @property {string} accentColor
 * @property {'light'|'dark'|'adaptive'|'contrast-hero'|string} surfaceMode
 * @property {object} visualContract
 * @property {string[]} agentHints Agent 执行时的短约束（英文）
 * @property {string[]} avoid 禁止项（英文）
 */

/** 自定义气质：不写入强制色板，由 Agent 在门禁内自由发挥 */
export const CUSTOM_STYLE_PACK_ID = 'custom';

/** @type {StylePack[]} */
export const STYLE_PACKS = [
  {
    id: CUSTOM_STYLE_PACK_ID,
    name: '自定义气质',
    tagline: '不预设色板与字体，由 Agent 按行业与内容自行设计视觉系统',
    inspiredBy: 'Agent-authored within WebDesign gates',
    siteTypes: ['b2b', 'landing', 'blog', 'news', 'affiliate', 'qa', 'forum', 'custom'],
    primaryColor: '',
    accentColor: '',
    surfaceMode: 'light',
    visualContract: {},
    agentHints: [
      'No locked palette or font pairing from a style pack — scaffold colors are provisional.',
      'Rewrite Material once into brand-tokens.css + site.config brand from topic/industry/refs, then Skin only from those tokens within Floor.',
      'Avoid AI-slop defaults (purple neon, Inter monopoly, emoji icons); do not open ui-ux as a second brief.',
    ],
    avoid: ['copying trademarked brand kits', 'scattering raw hex outside tokens', 'keeping the scaffold palette when a stronger brand fit exists'],
  },
  {
    id: 'infra-indigo',
    name: '基建靛彩',
    tagline: '深海军墨 + 靛紫主色，轻字重标题，金融基建气质',
    inspiredBy: 'Stripe-like infrastructure marketing',
    siteTypes: ['b2b', 'landing', 'custom'],
    primaryColor: '#533AFD',
    accentColor: '#0D253D',
    surfaceMode: 'contrast-hero',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'airy',
      radius: 'pill',
      motion: 'subtle',
      heroLayout: 'media-stage',
      imagery: 'mixed',
      surfaceTexture: 'technical-dot',
      layoutVariance: 'editorial',
      photoTreatment: 'tinted-subtle',
    },
    agentHints: [
      'Prefer thin/light display weights and tight tracking on H1.',
      'Upper third of marketing pages may use atmospheric gradient mesh; keep body on near-white.',
      'Primary CTA as tight-radius pill; avoid rainbow gradients.',
    ],
    avoid: ['purple-pink neon from-to stacks', 'emoji icons', 'Inter/Roboto as sole display stack'],
  },
  {
    id: 'eng-minimal',
    name: '工程极简',
    tagline: '近单色纸面、精密字距、产品向极简',
    inspiredBy: 'Linear-like product marketing',
    siteTypes: ['b2b', 'landing', 'saas', 'custom'],
    primaryColor: '#5E6AD2',
    accentColor: '#18181B',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'compact',
      radius: 'soft',
      motion: 'subtle',
      heroLayout: 'centered',
      imagery: 'geometric',
      surfaceTexture: 'clean',
      layoutVariance: 'structured',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Ultra-minimal chrome; one accent only.',
      'Dense but calm product UI language; hairline borders over heavy shadows.',
    ],
    avoid: ['busy bento rainbow tiles', 'serif display for product UI'],
  },
  {
    id: 'warm-paper',
    name: '暖纸编辑',
    tagline: '暖白画布、衬线标题、文档感阅读',
    inspiredBy: 'Notion-like warm editorial',
    siteTypes: ['blog', 'news', 'b2b', 'custom'],
    primaryColor: '#111111',
    accentColor: '#E3A008',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'editorial-serif',
      density: 'airy',
      radius: 'soft',
      motion: 'none',
      heroLayout: 'editorial',
      imagery: 'photo',
      surfaceTexture: 'editorial-grain',
      layoutVariance: 'editorial',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Warm off-white canvas; serif headlines with generous measure.',
      'Reading-first: prose-friendly widths, soft surfaces, low chrome.',
    ],
    avoid: ['dark cyberpunk skins', 'neon CTAs'],
  },
  {
    id: 'cinema-dark',
    name: '影院深色',
    tagline: '深色旗舰首屏、霓虹点缀、电影感叙事',
    inspiredBy: 'Shopify / Runway-like cinematic dark',
    siteTypes: ['landing', 'b2b', 'custom'],
    primaryColor: '#00E091',
    accentColor: '#F4F4F5',
    surfaceMode: 'dark',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'airy',
      radius: 'soft',
      motion: 'moderate',
      heroLayout: 'fullscreen',
      imagery: 'photo',
      surfaceTexture: 'clean',
      layoutVariance: 'editorial',
      photoTreatment: 'duotone',
    },
    agentHints: [
      'Dark-first hero with one neon accent reserved for primary CTA.',
      'Ultra-light display type; full-bleed photography with restrained overlays.',
    ],
    avoid: ['cream+terracotta default AI look', 'purple glow stacks'],
  },
  {
    id: 'swiss-precision',
    name: '瑞士精密',
    tagline: '细线网格、工程字体、工业参数感',
    inspiredBy: 'Technical Swiss / industrial docs',
    siteTypes: ['b2b', 'custom'],
    primaryColor: '#0F4C81',
    accentColor: '#F59E0B',
    surfaceMode: 'contrast-hero',
    visualContract: {
      fontPairing: 'swiss-technical',
      density: 'balanced',
      radius: 'sharp',
      motion: 'subtle',
      heroLayout: 'split',
      imagery: 'photo',
      surfaceTexture: 'hairline-grid',
      layoutVariance: 'balanced',
      photoTreatment: 'tinted-subtle',
    },
    agentHints: [
      'Hairline grids and tabular-nums for specs.',
      'Split hero with real product/factory photography when available.',
    ],
    avoid: ['pill-heavy consumer SaaS chrome'],
  },
  {
    id: 'docs-mint',
    name: '文档薄荷',
    tagline: '纸白阅读面、薄荷强调、文档站节奏',
    inspiredBy: 'Mintlify / Nuxt-like docs marketing',
    siteTypes: ['qa', 'blog', 'custom', 'b2b'],
    primaryColor: '#0D9373',
    accentColor: '#18181B',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'clean-clinical',
      density: 'balanced',
      radius: 'soft',
      motion: 'none',
      heroLayout: 'centered',
      imagery: 'geometric',
      surfaceTexture: 'clean',
      layoutVariance: 'structured',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Documentation-first: clear hierarchy, mint accent sparingly.',
      'Prefer structured lists and calm whitespace over marketing bento.',
    ],
    avoid: ['cinematic full-bleed video heroes'],
  },
  {
    id: 'mono-editorial',
    name: '单色编辑',
    tagline: '近单色舞台、墨纸对比、大字报标题',
    inspiredBy: 'OpenAI / Vercel-like monochrome editorial',
    siteTypes: ['landing', 'b2b', 'blog', 'custom'],
    primaryColor: '#111111',
    accentColor: '#71717A',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'airy',
      radius: 'sharp',
      motion: 'subtle',
      heroLayout: 'fullscreen',
      imagery: 'photo',
      surfaceTexture: 'clean',
      layoutVariance: 'editorial',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Near-monochrome; black ink on paper white; full-bleed imagery allowed.',
      'One grotesque face; massive display headlines with negative tracking.',
    ],
    avoid: ['multi-accent rainbow systems'],
  },
  {
    id: 'trust-blue',
    name: '信任蓝带',
    tagline: '机构蓝、白底色带、稳健转化',
    inspiredBy: 'Coinbase / enterprise trust marketing',
    siteTypes: ['b2b', 'landing', 'affiliate', 'custom'],
    primaryColor: '#0052FF',
    accentColor: '#0A2540',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'balanced',
      radius: 'pill',
      motion: 'subtle',
      heroLayout: 'split',
      imagery: 'mixed',
      surfaceTexture: 'clean',
      layoutVariance: 'structured',
      photoTreatment: 'tinted-subtle',
    },
    agentHints: [
      'Trust-first: clear hierarchy, institutional blue, rounded CTAs.',
      'Keep charts/numbers calm; avoid speculative hype copy.',
    ],
    avoid: ['crypto neon purple/pink'],
  },
  {
    id: 'atelier-cream',
    name: '高定工坊',
    tagline: '细衬线、宽留白、高定品牌叙事',
    inspiredBy: 'Luxury atelier / fashion house restraint',
    siteTypes: ['landing', 'blog', 'b2b', 'custom'],
    primaryColor: '#1C1917',
    accentColor: '#A8A29E',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'luxury-atelier',
      density: 'airy',
      radius: 'sharp',
      motion: 'none',
      heroLayout: 'editorial',
      imagery: 'photo',
      surfaceTexture: 'editorial-grain',
      layoutVariance: 'editorial',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Severe restraint: small uppercase chrome, large serif display, square corners.',
      'Photography-led; minimal UI chrome.',
    ],
    avoid: ['warm cream + terracotta AI default cliché overload', 'busy SaaS feature grids'],
  },
  {
    id: 'marketplace-warm',
    name: '市集暖珊瑚',
    tagline: '摄影驱动、暖珊瑚强调、圆润卡片',
    inspiredBy: 'Airbnb-like marketplace warmth',
    siteTypes: ['landing', 'affiliate', 'b2b', 'custom'],
    primaryColor: '#FF385C',
    accentColor: '#222222',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'balanced',
      radius: 'pill',
      motion: 'moderate',
      heroLayout: 'media-stage',
      imagery: 'photo',
      surfaceTexture: 'clean',
      layoutVariance: 'balanced',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Photography-first cards; warm coral reserved for primary actions.',
      'Rounded UI; hospitable copy tone without slang.',
    ],
    avoid: ['industrial hairline-only skins'],
  },
  {
    id: 'terminal-void',
    name: '终端虚空',
    tagline: '近黑画布、翠绿点缀、开发者终端感',
    inspiredBy: 'VoltAgent / terminal-native dark',
    siteTypes: ['landing', 'forum', 'qa', 'custom'],
    primaryColor: '#10B981',
    accentColor: '#E4E4E7',
    surfaceMode: 'dark',
    visualContract: {
      fontPairing: 'modern-flagship',
      density: 'compact',
      radius: 'soft',
      motion: 'subtle',
      heroLayout: 'centered',
      imagery: 'geometric',
      surfaceTexture: 'technical-dot',
      layoutVariance: 'structured',
      photoTreatment: 'duotone',
    },
    agentHints: [
      'Void-black canvas; emerald accent only on CTA/code highlights.',
      'Monospace accents OK for labels; keep marketing copy short.',
    ],
    avoid: ['bright consumer pastel themes'],
  },
  {
    id: 'newsroom-grid',
    name: '新闻室网格',
    tagline: '紧凑信息密度、头条矩阵、媒体灰阶',
    inspiredBy: 'Newsroom / media portal',
    siteTypes: ['news', 'blog', 'affiliate'],
    primaryColor: '#B91C1C',
    accentColor: '#171717',
    surfaceMode: 'light',
    visualContract: {
      fontPairing: 'editorial-serif',
      density: 'compact',
      radius: 'sharp',
      motion: 'none',
      heroLayout: 'editorial',
      imagery: 'photo',
      surfaceTexture: 'hairline-grid',
      layoutVariance: 'structured',
      photoTreatment: 'natural',
    },
    agentHints: [
      'Headline matrix + compact rails; newspaper rhythm without broadsheet clutter.',
      'Serif for headlines; sans for UI chrome.',
    ],
    avoid: ['fullscreen cinematic SaaS heroes'],
  },
];

export function listStylePacks(siteType = '') {
  const t = String(siteType || '').trim();
  if (!t) return STYLE_PACKS.slice();
  return STYLE_PACKS.filter((p) => !p.siteTypes?.length || p.siteTypes.includes(t));
}

export function getStylePack(id) {
  const key = String(id || '').trim();
  if (!key) return null;
  return STYLE_PACKS.find((p) => p.id === key) || null;
}

/**
 * 将风格包展开为蓝图字段补丁（含规范化字体家族）。
 */
export function stylePackToBlueprintPatch(packOrId, siteType = 'b2b') {
  const pack = typeof packOrId === 'string' ? getStylePack(packOrId) : packOrId;
  if (!pack) return null;
  // 自定义：只打标，不覆盖用户/行业已有色与契约
  if (pack.id === CUSTOM_STYLE_PACK_ID) {
    return { stylePackId: CUSTOM_STYLE_PACK_ID };
  }
  const pairing = resolveFontPairing(pack.visualContract?.fontPairing || 'modern-flagship');
  return {
    stylePackId: pack.id,
    primaryColor: pack.primaryColor,
    accentColor: pack.accentColor,
    surfaceMode: pack.surfaceMode,
    daisyTheme: 'brand',
    visualContract: {
      ...pack.visualContract,
      fontPairing: pairing.id,
      fontDisplay: pairing.displayFamily,
      fontBody: pairing.bodyFamily,
    },
  };
}

function hexToRgb(hex) {
  const h = String(hex || '')
    .trim()
    .replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

/** 0–100；越高越接近 */
export function colorSimilarityPercent(a, b) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return 0;
  const dist = Math.sqrt((ra.r - rb.r) ** 2 + (ra.g - rb.g) ** 2 + (ra.b - rb.b) ** 2);
  const max = Math.sqrt(3 * 255 * 255);
  return Math.round((1 - dist / max) * 100);
}

/**
 * 短 DESIGN 摘要（给 Agent 读，非第三方原文）。
 */
export function buildStylePackDesignBrief(packOrId, bp = {}) {
  const pack = typeof packOrId === 'string' ? getStylePack(packOrId) : packOrId;
  if (!pack) return '';

  if (pack.id === CUSTOM_STYLE_PACK_ID) {
    const lines = [
      `# DESIGN brief — ${pack.name} (\`${pack.id}\`)`,
      '',
      '> Custom style pack: no locked palette or font pairing. Agent authors the visual system within WebDesign gates.',
      '',
      '## Agent mandate',
      '- Invent a coherent primary/accent/surface system suited to the industry and topic.',
      '- Encode via `brand-tokens.css` / DaisyUI `data-theme="brand"` APIs; do not scatter raw hex in components.',
      '- Choose expressive fonts (avoid Inter / Roboto / Arial monopoly) via the project font-pairing catalog when possible.',
      '- Avoid AI-slop defaults: purple neon glow, emoji-as-icons, card-soup heroes.',
      '',
      '## Avoid',
      ...(pack.avoid || []).map((h) => `- ${h}`),
      '',
      '## Hard rules (WebDesign)',
      '- Content in `seed/*.json`; Astro is skin/structure only.',
      '- No emoji-as-UI icons; use `@lucide/astro`.',
    ];
    return `${lines.join('\n')}\n`;
  }

  const vc = bp.visualContract || pack.visualContract || {};
  const primary = bp.primaryColor || pack.primaryColor;
  const accent = bp.accentColor || pack.accentColor;
  const surface = bp.surfaceMode || pack.surfaceMode;
  const lines = [
    `# DESIGN brief — ${pack.name} (\`${pack.id}\`)`,
    '',
    `> Inspired by: ${pack.inspiredBy}. Not an official brand kit. Do not copy trademarks or proprietary assets.`,
    '',
    '## Colors',
    `- primary: \`${primary}\``,
    `- accent: \`${accent}\``,
    `- surfaceMode: \`${surface}\``,
    '',
    '## Visual contract',
    `- fontPairing: \`${vc.fontPairing || ''}\``,
    `- density: \`${vc.density || ''}\` · radius: \`${vc.radius || ''}\` · motion: \`${vc.motion || ''}\``,
    `- heroLayout: \`${vc.heroLayout || ''}\` · imagery: \`${vc.imagery || ''}\``,
    `- surfaceTexture: \`${vc.surfaceTexture || ''}\` · layoutVariance: \`${vc.layoutVariance || ''}\` · photoTreatment: \`${vc.photoTreatment || ''}\``,
    '',
    '## Agent hints',
    ...(pack.agentHints || []).map((h) => `- ${h}`),
    '',
    '## Avoid',
    ...(pack.avoid || []).map((h) => `- ${h}`),
    '',
    '## Hard rules (WebDesign)',
    '- Content in `seed/*.json`; Astro is skin/structure only.',
    '- Consume pre-compiled `brand-tokens.css` / `data-theme="brand"`; no scattered hex.',
    '- No emoji-as-UI icons; use `@lucide/astro`.',
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * 根据主色等公开信号推荐最接近的风格包（参考站 inspect / 无手工选型时）。
 */
export function suggestStylePackFromSignals({ primaryColor = '', siteType = '' } = {}) {
  const pool = listStylePacks(siteType).filter(
    (p) => p.id !== CUSTOM_STYLE_PACK_ID && p.primaryColor,
  );
  if (!pool.length) return null;
  let best = null;
  let bestScore = -1;
  for (const pack of pool) {
    const score = colorSimilarityPercent(primaryColor, pack.primaryColor);
    if (score > bestScore) {
      bestScore = score;
      best = pack;
    }
  }
  if (!best || bestScore < 55) return null;
  return {
    id: best.id,
    name: best.name,
    score: bestScore,
    tagline: best.tagline,
    inspiredBy: best.inspiredBy,
  };
}

/**
 * 对照蓝图与风格包，返回符合度检查（供 UI audit Finish 档）。
 */
export function auditStylePackConformance(bp, siteCfg = {}) {
  const packId = String(bp?.stylePackId || siteCfg?.brand?.stylePackId || '').trim();
  const pack = getStylePack(packId);
  if (!pack) {
    return {
      active: false,
      packId: '',
      checks: [],
    };
  }
  // 自定义气质：不强制色板符合度，只确认已授权 Agent 发挥
  if (pack.id === CUSTOM_STYLE_PACK_ID) {
    return {
      active: true,
      packId: pack.id,
      packName: pack.name,
      checks: [
        {
          id: 'style-pack-custom',
          ok: true,
          title: '自定义气质（Agent 发挥）',
          detail: '未锁定风格包色板；Agent 须在 ui-ux-design-system 门禁内自建一致视觉系统',
          tier: 'finish',
        },
      ],
    };
  }
  const primary = bp?.primaryColor || siteCfg?.brand?.primaryColor || '';
  const accent = bp?.accentColor || siteCfg?.brand?.accentColor || '';
  const surface = bp?.surfaceMode || siteCfg?.brand?.surfaceMode || '';
  const vc = bp?.visualContract || siteCfg?.brand?.visualContract || {};
  const primarySim = colorSimilarityPercent(primary, pack.primaryColor);
  const accentSim = colorSimilarityPercent(accent, pack.accentColor);
  const fontOk = String(vc.fontPairing || '') === String(pack.visualContract.fontPairing || '');
  const surfaceOk =
    String(surface) === String(pack.surfaceMode) ||
    (pack.surfaceMode === 'contrast-hero' &&
      (surface === 'contrast-hero' || surface === 'adaptive'));
  const heroOk =
    !pack.visualContract.heroLayout ||
    pack.visualContract.heroLayout === 'auto' ||
    String(vc.heroLayout || '') === String(pack.visualContract.heroLayout);

  return {
    active: true,
    packId: pack.id,
    packName: pack.name,
    checks: [
      {
        id: 'style-pack-primary',
        ok: primarySim >= 78,
        title: `风格包主色接近度（${pack.name}）`,
        detail:
          primarySim >= 78
            ? `主色与风格包相似度 ${primarySim}%`
            : `主色偏离风格包（相似度 ${primarySim}%）；期望约 ${pack.primaryColor}，当前 ${primary || '未设'}`,
        tier: 'finish',
      },
      {
        id: 'style-pack-accent',
        ok: accentSim >= 70,
        title: `风格包辅色接近度（${pack.name}）`,
        detail:
          accentSim >= 70
            ? `辅色与风格包相似度 ${accentSim}%`
            : `辅色偏离风格包（相似度 ${accentSim}%）；期望约 ${pack.accentColor}`,
        tier: 'finish',
      },
      {
        id: 'style-pack-font',
        ok: fontOk,
        title: '风格包字体配对',
        detail: fontOk
          ? `字体配对 \`${vc.fontPairing}\` 与风格包一致`
          : `字体配对应为 \`${pack.visualContract.fontPairing}\`，当前 \`${vc.fontPairing || '未设'}\``,
        tier: 'finish',
      },
      {
        id: 'style-pack-surface',
        ok: surfaceOk,
        title: '风格包画布基调',
        detail: surfaceOk
          ? `surfaceMode \`${surface}\` 符合风格包`
          : `画布基调应为 \`${pack.surfaceMode}\`，当前 \`${surface || '未设'}\``,
        tier: 'finish',
      },
      {
        id: 'style-pack-hero',
        ok: heroOk,
        title: '风格包 Hero 构图',
        detail: heroOk
          ? `Hero \`${vc.heroLayout || 'auto'}\` 可接受`
          : `建议 Hero \`${pack.visualContract.heroLayout}\`（当前 \`${vc.heroLayout || '未设'}\`）`,
        tier: 'finish',
      },
    ],
  };
}
