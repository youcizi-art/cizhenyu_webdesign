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
    '## Core Pages',
    `- [Home](${origin}${buildLocalizedPath(locale, '/')}): ${company.slogan}`,
    `- [Essays](${origin}${buildLocalizedPath(locale, '/articles')}): Complete archive of long-form essays.`,
    `- [Archives](${origin}${buildLocalizedPath(locale, '/archives')}): Chronological publication timeline.`,
    `- [About](${origin}${buildLocalizedPath(locale, '/about')}): Author profile and writing philosophy.`,
    `- [RSS Feed](${origin}/rss.xml): Standard RSS 2.0 syndication feed.`,
  ];

  if (articles.length > 0) {
    lines.push('', '## Published Essays');
    for (const a of articles) {
      const link = `${origin}${buildLocalizedPath(locale, `/articles/${a.slug}`)}`;
      lines.push(`- [${a.title}](${link}): ${a.short_answer || a.summary}`);
    }
  }
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'CDN-Cache-Control': 'public, max-age=3600' },
  });
};
