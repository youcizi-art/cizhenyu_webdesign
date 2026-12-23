import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';
import { loadTestimonials } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const defLocale = getDefaultLocale();
  const locales = getSupportedLocales();
  const raw: SitemapSourceItem[] = [];

  for (const locale of locales) {
    for (const path of ['/', '/cases', '/about', '/contact']) {
      raw.push({
        restPath: path,
        locale,
        groupKey: `static:${path}`,
        priority: path === '/' ? '1.0' : '0.8',
        robots: 'index,follow',
        omitLocalePrefix: locale === defLocale,
      });
    }
    const stories = await loadTestimonials(locale).catch(() => []);
    for (const story of stories) {
      if (!story.slug) continue;
      raw.push({
        restPath: `/cases/${story.slug}`,
        locale,
        groupKey: `case:${story.slug}`,
        priority: '0.7',
        robots: 'index,follow',
        omitLocalePrefix: locale === defLocale,
      });
    }
  }

  return buildSitemapResponse(raw, origin, defLocale);
};
