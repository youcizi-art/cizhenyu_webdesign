import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadOffers, loadRoundups } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function clip(text: string, max = 1200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, offers, roundups] = await Promise.all([
    loadCompanyProfile(locale),
    loadOffers(locale),
    loadRoundups(locale),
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

  if (offers.length > 0) {
    lines.push('## Reviews');
    for (const o of offers) {
      const link = `${origin}${buildLocalizedPath(locale, `/reviews/${o.slug}`)}`;
      lines.push(
        `### ${o.title}`,
        '',
        clip(o.short_answer || o.verdict || o.title),
        '',
        `- URL: ${link}`,
        ''
      );
    }
  }
  if (roundups.length > 0) {
    lines.push('## Roundups');
    for (const r of roundups) {
      const link = `${origin}${buildLocalizedPath(locale, `/roundups/${r.slug}`)}`;
      lines.push(`### ${r.title}`, '', clip(r.summary || r.title), '', `- URL: ${link}`, '');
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
