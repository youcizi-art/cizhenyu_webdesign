import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';
import { loadArticles, loadOffers, loadRoundups } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const raw: SitemapSourceItem[] = [];

  for (const locale of locales) {
    for (const sp of [
      { path: '/', priority: '1.0' },
      { path: '/roundups', priority: '0.9' },
      { path: '/reviews', priority: '0.9' },
      { path: '/articles', priority: '0.8' },
      { path: '/about', priority: '0.6' },
    ]) {
      raw.push({ restPath: sp.path, locale, groupKey: `static:${sp.path}`, priority: sp.priority, robots: 'index,follow' });
    }
    const [offers, roundups, articles] = await Promise.all([
      loadOffers(locale).catch(() => []),
      loadRoundups(locale).catch(() => []),
      loadArticles(locale).catch(() => []),
    ]);
    for (const o of offers) if (o.slug) raw.push({ restPath: `/reviews/${o.slug}`, locale, groupKey: `offer:${o.slug}`, priority: '0.8', robots: 'index,follow' });
    for (const r of roundups) if (r.slug) raw.push({ restPath: `/roundups/${r.slug}`, locale, groupKey: `roundup:${r.slug}`, priority: '0.8', robots: 'index,follow' });
    for (const a of articles) if (a.slug) raw.push({ restPath: `/articles/${a.slug}`, locale, groupKey: `article:${a.slug}`, priority: '0.7', lastmod: a.published_at, robots: 'index,follow' });
  }

  return buildSitemapResponse(raw, origin, defaultLocale);
};
