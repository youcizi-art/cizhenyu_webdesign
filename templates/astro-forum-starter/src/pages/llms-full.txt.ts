import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadPages, loadThreads } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function clip(text: string, max = 1200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, threads, pages] = await Promise.all([
    loadCompanyProfile(locale),
    loadThreads(locale),
    loadPages(locale),
  ]);

  const lines = [
    `# ${company.name} — full AI index`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    `- Compact index: ${origin}/llms.txt`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
    '## Discussions',
  ];
  for (const t of threads) {
    const link = `${origin}${buildLocalizedPath(locale, `/forum/${t.slug}`)}`;
    lines.push(`### ${t.title}`, '', clip(`by ${t.author_name}`), '', `- URL: ${link}`, '');
  }
  if (pages.length > 0) {
    lines.push('## Pages');
    for (const p of pages) {
      const link = `${origin}${buildLocalizedPath(locale, `/p/${p.slug}`)}`;
      lines.push(`### ${p.title}`, '', clip(p.summary || p.title), '', `- URL: ${link}`, '');
    }
  }

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
      'CDN-Cache-Control': 'public, max-age=1800',
    },
  });
};
