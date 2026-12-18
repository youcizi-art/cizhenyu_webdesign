import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const defLocale = getDefaultLocale();
  const locales = getSupportedLocales();
  const raw: SitemapSourceItem[] = locales.map((locale) => ({
    restPath: '/',
    locale,
    groupKey: 'static:/',
    priority: '1.0',
    robots: 'index,follow',
    omitLocalePrefix: locale === defLocale,
  }));
  return buildSitemapResponse(raw, origin, defLocale);
};
