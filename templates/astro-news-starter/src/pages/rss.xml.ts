import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadArticles, loadCompanyProfile } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

const esc = (v: string) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, articles] = await Promise.all([loadCompanyProfile(locale), loadArticles(locale)]);
  const items = articles
    .map((a) => {
      const link = `${origin}${buildLocalizedPath(locale, `/articles/${a.slug}`)}`;
      return `<item><title>${esc(a.title)}</title><link>${esc(link)}</link><guid>${esc(link)}</guid><pubDate>${new Date(a.published_at).toUTCString()}</pubDate><description>${esc(a.summary)}</description></item>`;
    })
    .join('\n    ');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(company.name)}</title><link>${esc(origin)}</link><description>${esc(company.summary)}</description>${items}</channel></rss>\n`;
  return new Response(xml, { status: 200, headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
};
