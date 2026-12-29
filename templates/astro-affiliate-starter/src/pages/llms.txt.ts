import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadOffers, loadRoundups } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, offers, roundups] = await Promise.all([
    loadCompanyProfile(locale),
    loadOffers(locale),
    loadRoundups(locale),
  ]);

  const lines = [
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Core Pages',
    `- [Home](${origin}${buildLocalizedPath(locale, '/')}): ${company.slogan}`,
    `- [Top Picks](${origin}${buildLocalizedPath(locale, '/roundups')}): Ranked side-by-side comparison roundups.`,
    `- [Reviews](${origin}${buildLocalizedPath(locale, '/reviews')}): Complete hands-on product review catalog.`,
    `- [Buying Guides](${origin}${buildLocalizedPath(locale, '/articles')}): Objective buying advice.`,
  ];

  if (offers.length > 0) {
    lines.push('', '## Top Rated Reviews');
    for (const o of offers) {
      const link = `${origin}${buildLocalizedPath(locale, `/reviews/${o.slug}`)}`;
      lines.push(`- [${o.title} (${o.rating}/10)](${link}): ${o.short_answer || o.verdict}`);
    }
  }
  if (roundups.length > 0) {
    lines.push('', '## Comparison Roundups');
    for (const r of roundups) {
      const link = `${origin}${buildLocalizedPath(locale, `/roundups/${r.slug}`)}`;
      lines.push(`- [${r.title}](${link}): ${r.summary}`);
    }
  }
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'CDN-Cache-Control': 'public, max-age=3600' },
  });
};
