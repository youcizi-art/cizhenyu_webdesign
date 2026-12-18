import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';
import { loadArticles } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const raw: SitemapSourceItem[] = [];

  for (const locale of locales) {
    for (const sp of [
      { path: '/', priority: '1.0' },
      { path: '/articles', priority: '0.8' },
      { path: '/archives', priority: '0.7' },
      { path: '/about', priority: '0.7' },
    ]) {
      raw.push({ restPath: sp.path, locale, groupKey: `static:${sp.path}`, priority: sp.priority, robots: 'index,follow' });
    }
    const articles = await loadArticles(locale).catch(() => []);
    for (const a of articles) {
      if (!a.slug) continue;
      raw.push({
        restPath: `/articles/${a.slug}`,
        locale,
        groupKey: `article:${a.languageGroupKey || a.slug}`,
        priority: '0.8',
        lastmod: a.published_at,
        robots: a.robots_directive || 'index,follow',
      });
    }
  }

  return buildSitemapResponse(raw, origin, defaultLocale);
};
