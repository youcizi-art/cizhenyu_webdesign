/**
 * 站点 Puck 页面 AST、Design Tokens 与 AI 定制区块注册管理器：
 * - 供 WebDesign Studio 后端 API 与 MCP（DSH / OpenCode CLI）共享调用；
 * - 写入前强制校验 Puck JSON AST 基本结构，防止 Agent 写坏页面导致画布白屏。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const BUILTIN_PUCK_BLOCKS = [
  { id: 'HeroSplit', category: 'hero', summary: '非对称商业首屏（H1 + 价值主张 + CTA + 主图或核心数据指标卡）' },
  { id: 'HeroCentered', category: 'hero', summary: '居中极简品牌首屏（H1 + 副标题 + 双按钮）' },
  { id: 'TrustStats', category: 'hero', summary: '4 列核心实力数据指标条' },
  { id: 'FeatureGrid', category: 'hero', summary: '2/3/4 列核心优势与能力特性网格' },
  { id: 'GeoAnswerBlock', category: 'cms', summary: 'GEO AI 权威简答块（自动读取企业 short_answer 或自定义）' },
  { id: 'ProductGridBlock', category: 'cms', summary: 'CMS / Seed 动态产品矩阵（可配列数与条数上限）' },
  { id: 'CaseShowcaseBlock', category: 'cms', summary: 'CMS / Seed 全球客户交付案例展示' },
  { id: 'ArticleFeedBlock', category: 'cms', summary: 'CMS / Seed 技术资讯与文章列表' },
  { id: 'FaqAccordionBlock', category: 'cms', summary: 'CMS / Seed 常见问题折叠手风琴' },
  { id: 'SmartFormBlock', category: 'conversion', summary: '智能询盘与自动化表单（主链路入 CRM + 支持绑定 Activepieces Webhook）' },
  { id: 'CtaBanner', category: 'conversion', summary: '高转化行动号召横幅（深色/蓝/浅灰三风格）' },
  { id: 'PricingTable', category: 'conversion', summary: '3 列商业合作/报价方案对比表' },
  { id: 'SectionContainer', category: 'layout', summary: '支持 Puck Slots 嵌套的自由容器区块' },
  { id: 'SplitColumns', category: 'layout', summary: '支持左右双栏 Slots 自由拖拽嵌套的分屏布局' },
  { id: 'RichText', category: 'layout', summary: '标准标题与图文段落块' },
];

export function sanitizePageKey(raw) {
  const cleaned = String(raw || 'home')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
  if (!cleaned) {
    throw new Error('pageKey 不能为空，仅支持英文字母、数字、连字符或下划线');
  }
  return cleaned;
}

export function listSitePuckPages(siteDir) {
  const pagesDir = join(siteDir, 'seed', 'pages');
  if (!existsSync(pagesDir)) {
    return [];
  }
  const items = [];
  for (const ent of readdirSync(pagesDir, { withFileTypes: true })) {
    if (!ent.isFile() || !ent.name.endsWith('.json')) continue;
    const key = ent.name.slice(0, -5);
    try {
      const doc = JSON.parse(readFileSync(join(pagesDir, ent.name), 'utf8'));
      items.push({
        pageKey: doc.pageKey || key,
        route: doc.route || (key === 'home' ? '/' : `/${key}`),
        locales: Object.keys(doc.locales || {}),
      });
    } catch {
      items.push({ pageKey: key, route: key === 'home' ? '/' : `/${key}`, locales: [] });
    }
  }
  items.sort((a, b) => (a.pageKey === 'home' ? -1 : b.pageKey === 'home' ? 1 : a.pageKey.localeCompare(b.pageKey)));
  return items;
}

export function readSitePageAst(siteDir, pageKeyRaw, locale = 'en-US') {
  const pageKey = sanitizePageKey(pageKeyRaw);
  const file = join(siteDir, 'seed', 'pages', `${pageKey}.json`);
  if (!existsSync(file)) {
    return {
      pageKey,
      route: pageKey === 'home' ? '/' : `/${pageKey}`,
      locale,
      exists: false,
      data: { root: { props: {} }, content: [] },
    };
  }
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const locales = doc?.locales || {};
  const data = locales[locale] || locales['en-US'] || Object.values(locales)[0] || { root: { props: {} }, content: [] };
  return {
    pageKey: doc.pageKey || pageKey,
    route: doc.route || (pageKey === 'home' ? '/' : `/${pageKey}`),
    locale,
    availableLocales: Object.keys(locales),
    exists: true,
    data,
  };
}

/** 校验 Puck Data AST 基本合法性，拦截缺少 content 数组或非法块节点的写入 */
export function validatePuckDataAst(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Puck 页面数据必须是 JSON 对象 ({ root, content })');
  }
  if (!Array.isArray(data.content)) {
    throw new Error('Puck 页面数据缺少 content 数组');
  }
  for (let i = 0; i < data.content.length; i += 1) {
    const item = data.content[i];
    if (!item || typeof item !== 'object') {
      throw new Error(`content[${i}] 必须是对象`);
    }
    if (typeof item.type !== 'string' || !item.type.trim()) {
      throw new Error(`content[${i}] 缺少有效的组件名 type`);
    }
    if (!item.props || typeof item.props !== 'object') {
      throw new Error(`content[${i}] (${item.type}) 缺少 props 对象`);
    }
    if (!item.props.id) {
      item.props.id = `${item.type.toLowerCase()}-${Date.now()}-${i}`;
    }
  }
  if (!data.root || typeof data.root !== 'object') {
    data.root = { props: {} };
  }
  return data;
}

export function writeSitePageAst(siteDir, pageKeyRaw, locale = 'en-US', data, routeOverride = '') {
  const pageKey = sanitizePageKey(pageKeyRaw);
  const validData = validatePuckDataAst(data);
  const pagesDir = join(siteDir, 'seed', 'pages');
  mkdirSync(pagesDir, { recursive: true });
  const file = join(pagesDir, `${pageKey}.json`);

  let doc = {
    pageKey,
    route: routeOverride || (pageKey === 'home' ? '/' : `/${pageKey}`),
    locales: {},
  };
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        doc = {
          pageKey: parsed.pageKey || pageKey,
          route: routeOverride || parsed.route || doc.route,
          locales: parsed.locales && typeof parsed.locales === 'object' ? parsed.locales : {},
        };
      }
    } catch {
      // ignore corrupted file
    }
  }
  doc.locales[locale] = validData;
  writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  return {
    ok: true,
    pageKey,
    route: doc.route,
    locale,
    blocksCount: validData.content.length,
    path: `seed/pages/${pageKey}.json`,
  };
}

export function listSitePuckBlocks(siteDir) {
  const customDir = join(siteDir, 'src', 'blocks', 'custom');
  const customBlocks = [];
  if (existsSync(customDir)) {
    for (const ent of readdirSync(customDir, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.endsWith('.tsx')) continue;
      const name = ent.name.slice(0, -4);
      customBlocks.push({
        id: name,
        category: 'custom',
        file: `src/blocks/custom/${ent.name}`,
        summary: 'AI 定制专属区块',
      });
    }
  }
  return {
    builtin: BUILTIN_PUCK_BLOCKS,
    custom: customBlocks,
  };
}

/**
 * 将 AI 新生成的 `src/blocks/custom/<BlockName>.tsx` 注册到 `src/blocks/custom/index.ts`。
 * 约定组件文件导出名为 `<BlockName>Config` 或默认导出 `ComponentConfig`。
 */
export function registerCustomPuckBlock(siteDir, blockNameRaw) {
  const blockName = String(blockNameRaw || '').trim();
  if (!/^[A-Z][a-zA-Z0-9]{1,48}$/.test(blockName)) {
    throw new Error('blockName 必须采用 PascalCase（例如 ValveSelectorBlock）');
  }
  const customDir = resolve(join(siteDir, 'src', 'blocks', 'custom'));
  const blockFile = join(customDir, `${blockName}.tsx`);
  if (!existsSync(blockFile)) {
    throw new Error(`未找到自定义区块源码文件: src/blocks/custom/${blockName}.tsx`);
  }

  const files = readdirSync(customDir)
    .filter((f) => f.endsWith('.tsx') && /^[A-Z][a-zA-Z0-9]+\.tsx$/.test(f))
    .sort();

  const imports = [];
  const entries = [];
  for (const file of files) {
    const name = file.slice(0, -4);
    const raw = readFileSync(join(customDir, file), 'utf8');
    const configExport = `${name}Config`;
    if (raw.includes(`export const ${configExport}`) || raw.includes(`export { ${configExport}`)) {
      imports.push(`import { ${configExport} } from './${name}';`);
      entries.push(`  ${name}: ${configExport},`);
    } else {
      imports.push(`import ${configExport} from './${name}';`);
      entries.push(`  ${name}: ${configExport},`);
    }
  }

  const indexContent = [
    "import type { ComponentConfig } from '@puckeditor/core';",
    ...imports,
    '',
    'export const CUSTOM_BLOCKS: Record<string, ComponentConfig<any>> = {',
    ...entries,
    '};',
    '',
  ].join('\n');

  writeFileSync(join(customDir, 'index.ts'), indexContent, 'utf8');
  return {
    ok: true,
    registered: blockName,
    totalCustomBlocks: files.length,
    indexFile: 'src/blocks/custom/index.ts',
  };
}

export function readDesignTokens(siteDir) {
  const file = join(siteDir, 'src', 'data', 'design-tokens.json');
  const fallback = {
    primaryColor: '#1d4ed8',
    accentColor: '#0f766e',
    surfaceTone: 'light',
    radiusStyle: 'rounded',
    fontHeading: 'Inter, system-ui, -apple-system, sans-serif',
    fontBody: 'Inter, system-ui, -apple-system, sans-serif',
    maxWidth: '7xl',
  };
  if (!existsSync(file)) return fallback;
  try {
    return { ...fallback, ...JSON.parse(readFileSync(file, 'utf8')) };
  } catch {
    return fallback;
  }
}

export function writeDesignTokens(siteDir, patch = {}) {
  const next = { ...readDesignTokens(siteDir), ...(patch || {}) };
  const file = join(siteDir, 'src', 'data', 'design-tokens.json');
  mkdirSync(join(siteDir, 'src', 'data'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}
