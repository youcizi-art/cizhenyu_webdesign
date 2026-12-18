import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';
import { loadThreads } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const raw: SitemapSourceItem[] = [];

  for (const locale of locales) {
    raw.push(
      { restPath: '/', locale, groupKey: 'static:/', priority: '1.0', changefreq: 'daily', robots: 'index,follow' },
      { restPath: '/forum', locale, groupKey: 'static:/forum', priority: '0.9', changefreq: 'daily', robots: 'index,follow' },
    );
    const threads = await loadThreads(locale).catch(() => []);
    for (const t of threads) {
      if (!t.slug) continue;
      raw.push({ restPath: `/forum/${t.slug}`, locale, groupKey: `thread:${t.slug}`, priority: '0.8', changefreq: 'daily', lastmod: t.created_date, robots: 'index,follow' });
    }
  }

  return buildSitemapResponse(raw, origin, defaultLocale);
};
