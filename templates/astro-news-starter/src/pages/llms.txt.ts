import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadArticles, loadCompanyProfile } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, articles] = await Promise.all([loadCompanyProfile(locale), loadArticles(locale)]);
  const lines = [
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Newsroom Endpoints',
    `- [Headlines](${origin}${buildLocalizedPath(locale, '/')})`,
    `- [24/7 Newsflash](${origin}${buildLocalizedPath(locale, '/flash')})`,
    `- [In-Depth Reports](${origin}${buildLocalizedPath(locale, '/articles')})`,
    `- [RSS Feed](${origin}/rss.xml)`,
    '',
    '## Latest Reports',
    ...articles.map((a) => `- [${a.title}](${origin}${buildLocalizedPath(locale, `/articles/${a.slug}`)}): ${a.short_answer || a.summary}`),
    '',
  ];
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '');
  return new Response(lines.join('\n'), { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=1800', 'CDN-Cache-Control': 'public, max-age=1800' } });
};
