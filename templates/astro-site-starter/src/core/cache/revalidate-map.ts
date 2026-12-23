/**
 * 集合 slug → 需要失效的路径前缀（不含 locale）。
 * 线上集合可能是 `{SITE_KEY}_product` 等，须按逻辑后缀匹配。
 */

export const COLLECTION_PATH_PREFIXES: Record<string, string[]> = {
  b2b_product: ['/products'],
  product: ['/products'],
  b2b_article: ['/articles'],
  article: ['/articles'],
  case_study: ['/', '/cases'],
  industry: ['/', '/industries', '/solutions'],
  resource: ['/resources', '/downloads'],
  content_block: ['/'],
  page: ['/p'],
  nav_menu: ['/'],
  nav_menu_item: ['/'],
  b2b_faq: ['/', '/faq', '/articles'],
  faq: ['/', '/faq', '/articles'],
  b2b_company_info: ['/', '/about', '/contact'],
  company_info: ['/', '/about', '/contact'],
  b2b_inquiry: [],
};

/** 影响全站 chrome（头尾导航 / 公司信息）时额外失效的主要入口 */
export const CHROME_EXTRA_PREFIXES = [
  '/',
  '/products',
  '/articles',
  '/cases',
  '/industries',
  '/solutions',
  '/resources',
  '/downloads',
  '/faq',
  '/about',
  '/contact',
] as const;

export function toTemplateCollectionSlug(slug: string): string | null {
  const raw = String(slug || '').trim().toLowerCase();
  if (!raw) return null;
  if (COLLECTION_PATH_PREFIXES[raw]) return raw;
  // longest key first — avoid `page` matching before `nav_menu_item`-style suffixes incorrectly
  const keys = Object.keys(COLLECTION_PATH_PREFIXES).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (raw === key || raw.endsWith(`_${key}`)) return key;
  }
  return null;
}

function isChromeCollection(templateSlug: string) {
  return (
    templateSlug === 'b2b_company_info' ||
    templateSlug === 'company_info' ||
    templateSlug === 'nav_menu' ||
    templateSlug === 'nav_menu_item' ||
    templateSlug === 'content_block'
  );
}

/** 统一 pathname：保留 `/`，其余去掉尾部 `/` */
export function normalizePathname(path: string): string {
  const raw = String(path || '').trim();
  if (!raw) return '/';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  const noHash = withSlash.split('#')[0] || '/';
  const noQuery = noHash.split('?')[0] || '/';
  if (noQuery.length > 1 && noQuery.endsWith('/')) {
    return noQuery.replace(/\/+$/, '') || '/';
  }
  return noQuery || '/';
}

/**
 * 失效路径展开：补齐各语种前缀。
 * 默认语种公开路径无前缀；同时失效 /{locale}/... 以便 rewrite/旧链兼容。
 */
export function expandPurgePaths(
  paths: string[],
  locales: string[],
  defaultLocale: string
): string[] {
  const out = new Set<string>();
  const def = String(defaultLocale || '').trim();
  const codes = locales.map((l) => String(l || '').trim()).filter(Boolean);

  for (const raw of paths) {
    const trimmed = String(raw || '').trim();
    if (!trimmed || trimmed === '/*' || trimmed === '*') {
      out.add('/*');
      continue;
    }
    const path = normalizePathname(trimmed);
    out.add(path);

    const hasLocalePrefix = codes.some(
      (locale) => path === `/${locale}` || path.startsWith(`/${locale}/`)
    );
    if (!hasLocalePrefix) {
      for (const locale of codes) {
        if (path === '/') out.add(`/${locale}`);
        else out.add(`/${locale}${path}`);
      }
      // 兼容无前缀 canonical（若日后切默认语种无前缀）
      if (def) out.add(path);
    }
  }
  return [...out];
}

function expandPrefixes(prefixes: Iterable<string>, locales: string[], defaultLocale: string) {
  return expandPurgePaths([...prefixes], locales, defaultLocale);
}

export function pathsForCollections(
  collections: string[],
  locales: string[],
  defaultLocale: string
) {
  const prefixes = new Set<string>();
  let chrome = false;
  for (const slug of collections) {
    const template = toTemplateCollectionSlug(slug);
    if (!template) continue;
    if (isChromeCollection(template)) chrome = true;
    for (const prefix of COLLECTION_PATH_PREFIXES[template] || []) {
      prefixes.add(prefix);
    }
  }
  if (chrome) {
    for (const p of CHROME_EXTRA_PREFIXES) prefixes.add(p);
  }
  if (!prefixes.size) return [] as string[];
  return expandPrefixes(prefixes, locales, defaultLocale);
}

export function pathsForChromePurge(locales: string[], defaultLocale: string) {
  return expandPrefixes(CHROME_EXTRA_PREFIXES, locales, defaultLocale);
}

export function normalizePurgePathInput(input: string): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;
  try {
    if (/^https?:\/\//i.test(raw)) {
      const u = new URL(raw);
      return normalizePathname(u.pathname || '/');
    }
  } catch {
    return null;
  }
  return normalizePathname(raw);
}
