import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadDocPages, loadQuestions } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, docs, qs] = await Promise.all([loadCompanyProfile(locale), loadDocPages(locale), loadQuestions(locale)]);
  const lines = [
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Documentation',
    ...docs.map((d) => `- [${d.title}](${origin}${buildLocalizedPath(locale, `/docs/${d.slug}`)}): ${d.short_answer || d.summary}`),
    '',
    '## Verified Q&A',
    ...qs.map((q) => `- [${q.title}](${origin}${buildLocalizedPath(locale, `/questions/${q.slug}`)}): ${q.short_answer || q.topic}`),
    '',
  ];
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '');
  return new Response(lines.join('\n'), { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'CDN-Cache-Control': 'public, max-age=3600' } });
};
