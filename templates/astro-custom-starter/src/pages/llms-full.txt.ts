import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadArticles, loadCompanyProfile, loadPages } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function clip(text: string, max = 1200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, pages, articles] = await Promise.all([
    loadCompanyProfile(locale),
    loadPages(locale),
    loadArticles(locale),
  ]);

  const lines = [
    `# ${company.name} — full AI index`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    `- Compact index: ${origin}/llms.txt`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
  ];

  if (pages.length > 0) {
    lines.push('## Pages');
    for (const p of pages) {
      const link = `${origin}${buildLocalizedPath(locale, `/p/${p.slug}`)}`;
      lines.push(`### ${p.title}`, '', clip(p.summary || p.title), '', `- URL: ${link}`, '');
    }
  }
  if (articles.length > 0) {
    lines.push('## Articles');
    for (const a of articles) {
      const link = `${origin}${buildLocalizedPath(locale, `/articles/${a.slug}`)}`;
      lines.push(`### ${a.title}`, '', clip(a.summary || a.title), '', `- URL: ${link}`, '');
    }
  }

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'CDN-Cache-Control': 'public, max-age=3600',
    },
  });
};
