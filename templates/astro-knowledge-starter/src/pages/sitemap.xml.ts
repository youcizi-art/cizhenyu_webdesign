import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getSupportedLocales } from '@/core/i18n/locale';
import { loadDocPages, loadQuestions } from '@/data/loaders/site-loader';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const urls: string[] = [];
  for (const loc of locales) {
    urls.push(`${origin}${buildLocalizedPath(loc, '/')}`, `${origin}${buildLocalizedPath(loc, '/docs')}`, `${origin}${buildLocalizedPath(loc, '/questions')}`, `${origin}${buildLocalizedPath(loc, '/glossary')}`);
    const [docs, qs] = await Promise.all([loadDocPages(loc).catch(() => []), loadQuestions(loc).catch(() => [])]);
    for (const d of docs) if (d.slug) urls.push(`${origin}${buildLocalizedPath(loc, `/docs/${d.slug}`)}`);
    for (const q of qs) if (q.slug) urls.push(`${origin}${buildLocalizedPath(loc, `/questions/${q.slug}`)}`);
  }
  const body = urls.map((u) => `<url><loc>${u}</loc><changefreq>weekly</changefreq></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>\n`, {
    status: 200,
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
};
