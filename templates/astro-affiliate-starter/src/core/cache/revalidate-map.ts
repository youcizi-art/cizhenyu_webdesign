export const COLLECTION_PATH_PREFIXES: Record<string, string[]> = {
  company_info: ['/', '/about'],
  nav_menu: ['/'],
  nav_menu_item: ['/'],
  content_block: ['/'],
  offer: ['/', '/reviews', '/roundups'],
  roundup: ['/', '/roundups'],
  article: ['/', '/articles'],
  faq: ['/'],
};

export const CHROME_EXTRA_PREFIXES = ['/', '/reviews', '/roundups', '/articles', '/about'] as const;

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

export function normalizePathname(path: string): string {
  const raw = String(path || '').trim();
  if (!raw) return '/';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  const clean = withSlash.split('#')[0].split('?')[0] || '/';
  return clean.length > 1 && clean.endsWith('/') ? clean.replace(/\/+$/, '') : clean;
}

export function expandPurgePaths(paths: string[], locales: string[], _defaultLocale: string): string[] {
  const out = new Set<string>(['/']);
  for (const raw of paths) {
    const p = normalizePathname(raw);
    out.add(p);
    for (const loc of locales) {
      out.add(p === '/' ? `/${loc}` : `/${loc}${p}`);
    }
  }
  return [...out];
}

export function pathsForCollections(collections: string[], locales: string[], defaultLocale: string) {
  const prefixes = new Set<string>(['/']);
  for (const slug of collections) {
    const key = toTemplateCollectionSlug(slug);
    if (!key) continue;
    for (const p of COLLECTION_PATH_PREFIXES[key] || []) prefixes.add(p);
  }
  return expandPurgePaths([...prefixes], locales, defaultLocale);
}

export function pathsForChromePurge(locales: string[], defaultLocale: string) {
  return expandPurgePaths([...CHROME_EXTRA_PREFIXES], locales, defaultLocale);
}

export function normalizePurgePathInput(input: string): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;
  try {
    if (/^https?:\/\//i.test(raw)) return normalizePathname(new URL(raw).pathname || '/');
  } catch {
    return null;
  }
  return normalizePathname(raw);
}
