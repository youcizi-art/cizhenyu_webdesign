import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadDocPages, loadQuestions } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function clip(text: string, max = 1200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, docs, qs] = await Promise.all([
    loadCompanyProfile(locale),
    loadDocPages(locale),
    loadQuestions(locale),
  ]);

  const lines = [
    `# ${company.name} — full AI index`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    `- Compact index: ${origin}/llms.txt`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
    '## Documentation',
  ];
  for (const d of docs) {
    const link = `${origin}${buildLocalizedPath(locale, `/docs/${d.slug}`)}`;
    lines.push(`### ${d.title}`, '', clip(d.short_answer || d.summary || d.title), '', `- URL: ${link}`, '');
  }
  if (qs.length > 0) {
    lines.push('## Q&A');
    for (const q of qs) {
      const link = `${origin}${buildLocalizedPath(locale, `/questions/${q.slug}`)}`;
      lines.push(`### ${q.title}`, '', clip(q.short_answer || q.topic || q.title), '', `- URL: ${link}`, '');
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
