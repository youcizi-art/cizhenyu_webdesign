import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const defLocale = getDefaultLocale();
  const locales = getSupportedLocales();
  const urls = locales.map((loc) => (loc === defLocale ? `${origin}/` : `${origin}/${loc}`));
  const body = urls
    .map((loc) => `<url><loc>${loc}</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`)
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>\n`;
  return new Response(xml, {
    status: 200,
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
};
