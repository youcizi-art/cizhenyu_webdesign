import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';
import { loadArticles, loadPages } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const raw: SitemapSourceItem[] = [];

  for (const locale of locales) {
    for (const sp of [
      { path: '/', priority: '1.0', changefreq: 'hourly' },
      { path: '/flash', priority: '0.9', changefreq: 'hourly' },
      { path: '/articles', priority: '0.8', changefreq: 'daily' },
      { path: '/about', priority: '0.6', changefreq: 'monthly' },
    ]) {
      raw.push({ restPath: sp.path, locale, groupKey: `static:${sp.path}`, priority: sp.priority, changefreq: sp.changefreq, robots: 'index,follow' });
    }
    const [articles, pages] = await Promise.all([
      loadArticles(locale).catch(() => []),
      loadPages(locale).catch(() => []),
    ]);
    for (const a of articles) {
      if (!a.slug) continue;
      raw.push({ restPath: `/articles/${a.slug}`, locale, groupKey: `article:${a.slug}`, priority: '0.8', changefreq: 'daily', lastmod: a.published_at, robots: 'index,follow' });
    }
    for (const page of pages) {
      if (!page.slug) continue;
      raw.push({
        restPath: `/p/${page.slug}`,
        locale,
        groupKey: `page:${page.slug}`,
        priority: '0.65',
        robots: page.robots_directive || 'index,follow',
      });
    }
  }

  return buildSitemapResponse(raw, origin, defaultLocale);
};
