/**
 * 多语言路径解析与 hreflang 生成器。
 * 默认语种无前缀（prefix_except_default，对齐 cizhenyu_astro）：
 * - 公开 URL：默认语种 `/about`，其它语种 `/zh-CN/about`
 * - 内部页面仍在 pages/[locale]/...，由 middleware rewrite 接入
 */
import { getSiteConfig } from '@/core/cms/runtime-env';

export function getSupportedLocales(): string[] {
  const cfg = getSiteConfig();
  return Array.isArray(cfg.locales) && cfg.locales.length > 0 ? cfg.locales : ['en-US'];
}

export function getDefaultLocale(): string {
  const cfg = getSiteConfig();
  const locales = getSupportedLocales();
  if (cfg.defaultLocale && locales.includes(cfg.defaultLocale)) {
    return cfg.defaultLocale;
  }
  if (locales.includes('en-US')) return 'en-US';
  if (locales.includes('en')) return 'en';
  return locales[0] || 'en-US';
}

export function isSupportedLocale(candidate: string | undefined): boolean {
  if (!candidate) return false;
  return getSupportedLocales().some((l) => l.toLowerCase() === candidate.toLowerCase());
}

export function normalizeLocaleCode(candidate: string | undefined): string {
  const locales = getSupportedLocales();
  const hit = locales.find((l) => l.toLowerCase() === String(candidate || '').toLowerCase());
  return hit || getDefaultLocale();
}

/** 公开路径：默认语种不加前缀 */
export function buildLocalizedPath(locale: string, subPath = '/'): string {
  const clean = subPath.startsWith('/') ? subPath : `/${subPath}`;
  const normalized = clean === '/' ? '/' : clean.replace(/\/$/, '');
  const code = normalizeLocaleCode(locale);
  const def = getDefaultLocale();
  if (code === def) {
    return normalized || '/';
  }
  if (normalized === '/') return `/${code}`;
  return `/${code}${normalized}`;
}

export function stripLocaleFromPathname(pathname: string): {
  locale: string | null;
  restPath: string;
} {
  const segs = pathname.split('/').filter(Boolean);
  if (segs.length === 0) return { locale: null, restPath: '/' };
  const first = segs[0];
  if (isSupportedLocale(first)) {
    const rest = '/' + segs.slice(1).join('/');
    return { locale: normalizeLocaleCode(first), restPath: rest || '/' };
  }
  return { locale: null, restPath: pathname };
}

export function buildHreflangAlternates(restPath: string): Array<{ hreflang: string; href: string }> {
  const locales = getSupportedLocales();
  const def = getDefaultLocale();
  const list = locales.map((code) => ({
    hreflang: code,
    href: buildLocalizedPath(code, restPath),
  }));
  list.push({
    hreflang: 'x-default',
    href: buildLocalizedPath(def, restPath),
  });
  return list;
}
