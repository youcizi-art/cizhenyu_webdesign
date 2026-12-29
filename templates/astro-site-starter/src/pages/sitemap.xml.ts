import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import {
  loadArticles,
  loadCaseStudies,
  loadIndustries,
  loadPages,
  loadProducts,
  loadResources,
} from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

type SitemapEntry = {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
  alternates?: Array<{ hreflang: string; href: string }>;
  robots?: string;
};

function escapeXml(value: string) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isNoindex(robots: string) {
  return /\bnoindex\b/i.test(robots || '');
}

/** Build-day fallback so every sitemap URL carries lastmod (GEO / freshness). */
function fallbackLastmod() {
  return new Date().toISOString().slice(0, 10);
}

function entityLastmod(row: { updated_at?: string; publishedAt?: string }) {
  const raw = String(row.updated_at || row.publishedAt || '').trim();
  if (!raw) return fallbackLastmod();
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return fallbackLastmod();
  return d.toISOString().slice(0, 10);
}

function attachAlternates(
  items: Array<{
    restPath: string;
    locale: string;
    groupKey: string;
    priority: string;
    lastmod?: string;
    robots?: string;
  }>,
  origin: string,
  defaultLocale: string
): SitemapEntry[] {
  const byGroup = new Map<string, typeof items>();
  for (const item of items) {
    if (isNoindex(item.robots || '')) continue;
    const list = byGroup.get(item.groupKey) || [];
    list.push(item);
    byGroup.set(item.groupKey, list);
  }

  const entries: SitemapEntry[] = [];
  const seen = new Set<string>();

  for (const group of byGroup.values()) {
    const alternates = group.map((item) => ({
      hreflang: item.locale,
      href: `${origin}${buildLocalizedPath(item.locale, item.restPath)}`,
    }));
    const defaultHit = group.find((item) => item.locale === defaultLocale) || group[0];
    if (defaultHit) {
      alternates.push({
        hreflang: 'x-default',
        href: `${origin}${buildLocalizedPath(defaultHit.locale, defaultHit.restPath)}`,
      });
    }

    for (const item of group) {
      const loc = `${origin}${buildLocalizedPath(item.locale, item.restPath)}`;
      if (!loc || seen.has(loc)) continue;
      seen.add(loc);
      entries.push({
        loc,
        changefreq: 'weekly',
        priority: item.priority,
        ...(item.lastmod ? { lastmod: item.lastmod } : {}),
        alternates,
      });
    }
  }

  return entries;
}

function renderSitemapXml(entries: SitemapEntry[]) {
  const body = entries
    .map((item) => {
      const bits = [`<loc>${escapeXml(item.loc)}</loc>`];
      if (item.lastmod) bits.push(`<lastmod>${escapeXml(item.lastmod)}</lastmod>`);
      if (item.changefreq) bits.push(`<changefreq>${escapeXml(item.changefreq)}</changefreq>`);
      if (item.priority) bits.push(`<priority>${escapeXml(item.priority)}</priority>`);
      for (const alt of item.alternates || []) {
        bits.push(
          `<xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`
        );
      }
      return `<url>${bits.join('')}</url>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${body}</urlset>\n`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const staticPaths = [
    { path: '/', priority: '1.0' },
    { path: '/products', priority: '0.8' },
    { path: '/articles', priority: '0.8' },
    { path: '/cases', priority: '0.8' },
    { path: '/industries', priority: '0.7' },
    { path: '/solutions', priority: '0.7' },
    { path: '/resources', priority: '0.7' },
    { path: '/downloads', priority: '0.7' },
    { path: '/faq', priority: '0.7' },
    { path: '/about', priority: '0.8' },
    { path: '/contact', priority: '0.8' },
  ];

  const raw: Array<{
    restPath: string;
    locale: string;
    groupKey: string;
    priority: string;
    lastmod?: string;
    robots?: string;
  }> = [];

  for (const locale of locales) {
    for (const sp of staticPaths) {
      raw.push({
        restPath: sp.path,
        locale,
        groupKey: `static:${sp.path}`,
        priority: sp.priority,
        lastmod: fallbackLastmod(),
        robots: 'index,follow',
      });
    }

    const [products, articles, cases, industries, resources, pages] = await Promise.all([
      loadProducts(locale).catch(() => []),
      loadArticles(locale).catch(() => []),
      loadCaseStudies(locale).catch(() => []),
      loadIndustries(locale).catch(() => []),
      loadResources(locale).catch(() => []),
      loadPages(locale).catch(() => []),
    ]);

    for (const p of products) {
      if (!p.slug) continue;
      raw.push({
        restPath: `/products/${p.slug}`,
        locale,
        groupKey: `product:${p.languageGroupKey || p.slug}`,
        priority: '0.7',
        lastmod: entityLastmod(p),
        robots: p.robots_directive || 'index,follow',
      });
    }
    for (const a of articles) {
      if (!a.slug) continue;
      raw.push({
        restPath: `/articles/${a.slug}`,
        locale,
        groupKey: `article:${a.languageGroupKey || a.slug}`,
        priority: '0.7',
        lastmod: entityLastmod(a),
        robots: a.robots_directive || 'index,follow',
      });
    }
    for (const c of cases) {
      if (!c.slug) continue;
      raw.push({
        restPath: `/cases/${c.slug}`,
        locale,
        groupKey: `case:${c.slug}`,
        priority: '0.7',
        lastmod: entityLastmod(c),
        robots: c.robots_directive || 'index,follow',
      });
    }
    for (const ind of industries) {
      if (!ind.slug) continue;
      raw.push({
        restPath: `/industries/${ind.slug}`,
        locale,
        groupKey: `industry:${ind.slug}`,
        priority: '0.65',
        lastmod: entityLastmod(ind),
        robots: ind.robots_directive || 'index,follow',
      });
      raw.push({
        restPath: `/solutions/${ind.slug}`,
        locale,
        groupKey: `solution:${ind.slug}`,
        priority: '0.65',
        lastmod: entityLastmod(ind),
        robots: ind.robots_directive || 'index,follow',
      });
    }
    // resources are listed on /resources|/downloads index pages (no per-slug route yet)
    void resources;

    for (const page of pages) {
      if (!page.slug) continue;
      raw.push({
        restPath: `/p/${page.slug}`,
        locale,
        groupKey: `page:${page.languageGroupKey || page.slug}`,
        priority: '0.65',
        lastmod: entityLastmod(page),
        robots: page.robots_directive || 'index,follow',
      });
    }
  }

  const entries = attachAlternates(raw, origin, defaultLocale);
  return new Response(renderSitemapXml(entries), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'CDN-Cache-Control': 'public, max-age=300',
    },
  });
};
