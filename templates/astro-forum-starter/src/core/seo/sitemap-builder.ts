/**
 * 对齐 B2B 标杆的多语种 Sitemap XML 构建器：
 * 支持 xhtml:link hreflang 互链、x-default、lastmod、priority 与 noindex 过滤。
 */
import { buildLocalizedPath } from '@/core/i18n/locale';

export interface SitemapSourceItem {
  restPath: string;
  locale: string;
  groupKey: string;
  priority: string;
  changefreq?: string;
  lastmod?: string;
  robots?: string;
  /** 根路径直出（如单页默认语种） */
  omitLocalePrefix?: boolean;
}

function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toFullUrl(origin: string, item: SitemapSourceItem): string {
  if (item.omitLocalePrefix) {
    return item.restPath === '/' ? `${origin}/` : `${origin}${item.restPath}`;
  }
  return `${origin}${buildLocalizedPath(item.locale, item.restPath)}`;
}

export function buildSitemapResponse(
  rawItems: SitemapSourceItem[],
  origin: string,
  defaultLocale: string,
): Response {
  const byGroup = new Map<string, SitemapSourceItem[]>();
  for (const item of rawItems) {
    if (/\bnoindex\b/i.test(item.robots || '')) continue;
    const list = byGroup.get(item.groupKey) || [];
    list.push(item);
    byGroup.set(item.groupKey, list);
  }

  const seen = new Set<string>();
  const urlNodes: string[] = [];

  for (const group of byGroup.values()) {
    const alternates = group.map((it) => ({
      hreflang: it.locale,
      href: toFullUrl(origin, it),
    }));
    const defHit = group.find((it) => it.locale === defaultLocale) || group[0];
    if (defHit) {
      alternates.push({ hreflang: 'x-default', href: toFullUrl(origin, defHit) });
    }

    for (const it of group) {
      const loc = toFullUrl(origin, it);
      if (!loc || seen.has(loc)) continue;
      seen.add(loc);
      const bits = [`<loc>${escapeXml(loc)}</loc>`];
      const lastmod = String(it.lastmod || '').trim() || new Date().toISOString().slice(0, 10);
      bits.push(`<lastmod>${escapeXml(lastmod.slice(0, 10))}</lastmod>`);
      bits.push(`<changefreq>${escapeXml(it.changefreq || 'weekly')}</changefreq>`);
      bits.push(`<priority>${escapeXml(it.priority || '0.7')}</priority>`);
      for (const alt of alternates) {
        bits.push(
          `<xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`,
        );
      }
      urlNodes.push(`<url>${bits.join('')}</url>`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urlNodes.join('')}</urlset>\n`;
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'CDN-Cache-Control': 'public, max-age=300',
    },
  });
}
