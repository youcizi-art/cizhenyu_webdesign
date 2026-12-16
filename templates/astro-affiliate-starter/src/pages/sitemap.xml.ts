import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getSupportedLocales } from '@/core/i18n/locale';
import { loadArticles, loadOffers, loadRoundups } from '@/data/loaders/site-loader';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const urls: string[] = [];

  for (const loc of locales) {
    urls.push(
      `${origin}${buildLocalizedPath(loc, '/')}`,
      `${origin}${buildLocalizedPath(loc, '/reviews')}`,
      `${origin}${buildLocalizedPath(loc, '/roundups')}`,
      `${origin}${buildLocalizedPath(loc, '/articles')}`,
      `${origin}${buildLocalizedPath(loc, '/about')}`,
    );
    const [offers, roundups, articles] = await Promise.all([
      loadOffers(loc).catch(() => []),
      loadRoundups(loc).catch(() => []),
      loadArticles(loc).catch(() => []),
    ]);
    for (const o of offers) if (o.slug) urls.push(`${origin}${buildLocalizedPath(loc, `/reviews/${o.slug}`)}`);
    for (const r of roundups) if (r.slug) urls.push(`${origin}${buildLocalizedPath(loc, `/roundups/${r.slug}`)}`);
    for (const a of articles) if (a.slug) urls.push(`${origin}${buildLocalizedPath(loc, `/articles/${a.slug}`)}`);
  }

  const body = urls.map((u) => `<url><loc>${u}</loc><changefreq>weekly</changefreq></url>`).join('');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>\n`,
    { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } },
  );
};
