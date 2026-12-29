import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadPages, loadThreads } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, threads, pages] = await Promise.all([
    loadCompanyProfile(locale),
    loadThreads(locale),
    loadPages(locale),
  ]);
  const lines = [
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Featured Discussions',
    ...threads.map(
      (t) =>
        `- [${t.title}](${origin}${buildLocalizedPath(locale, `/forum/${t.slug}`)}): by ${t.author_name}`,
    ),
    '',
    '## Pages',
    ...pages.map(
      (p) =>
        `- [${p.title}](${origin}${buildLocalizedPath(locale, `/p/${p.slug}`)}): ${p.summary}`,
    ),
    '',
  ];
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '');
  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
      'CDN-Cache-Control': 'public, max-age=1800',
    },
  });
};
