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
    raw.push(
      { restPath: '/', locale, groupKey: 'static:/', priority: '1.0', robots: 'index,follow' },
      { restPath: '/about', locale, groupKey: 'static:/about', priority: '0.7', robots: 'index,follow' },
      { restPath: '/contact', locale, groupKey: 'static:/contact', priority: '0.7', robots: 'index,follow' },
      { restPath: '/articles', locale, groupKey: 'static:/articles', priority: '0.8', robots: 'index,follow' },
    );
    const [pages, articles] = await Promise.all([
      loadPages(locale).catch(() => []),
      loadArticles(locale).catch(() => []),
    ]);
    for (const p of pages) {
      if (!p.slug) continue;
      raw.push({
        restPath: `/p/${p.slug}`,
        locale,
        groupKey: `page:${p.slug}`,
        priority: '0.7',
        robots: p.robots_directive || 'index,follow',
      });
    }
    for (const a of articles) {
      if (!a.slug) continue;
      raw.push({
        restPath: `/articles/${a.slug}`,
        locale,
        groupKey: `article:${a.slug}`,
        priority: '0.8',
        lastmod: a.published_at || undefined,
        robots: a.robots_directive || 'index,follow',
      });
    }
  }

  return buildSitemapResponse(raw, origin, defaultLocale);
};
