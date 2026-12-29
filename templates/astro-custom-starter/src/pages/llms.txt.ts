import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadArticles, loadCompanyProfile, loadPages } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, pages, articles] = await Promise.all([
    loadCompanyProfile(locale),
    loadPages(locale),
    loadArticles(locale),
  ]);
  const lines = [
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Pages',
    `- [Home](${origin}${buildLocalizedPath(locale, '/')})`,
    `- [About](${origin}${buildLocalizedPath(locale, '/about')})`,
    `- [Contact](${origin}${buildLocalizedPath(locale, '/contact')})`,
    `- [Articles](${origin}${buildLocalizedPath(locale, '/articles')})`,
    ...pages.map(
      (p) =>
        `- [${p.title}](${origin}${buildLocalizedPath(locale, `/p/${p.slug}`)}): ${p.summary}`,
    ),
    '',
    '## Articles',
    ...articles.map(
      (a) =>
        `- [${a.title}](${origin}${buildLocalizedPath(locale, `/articles/${a.slug}`)}): ${a.summary}`,
    ),
    '',
  ];
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '');
  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'CDN-Cache-Control': 'public, max-age=3600',
    },
  });
};
