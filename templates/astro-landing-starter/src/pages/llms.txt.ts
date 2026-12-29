import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadFaqs } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, faqs] = await Promise.all([loadCompanyProfile(locale), loadFaqs(locale)]);

  const lines: string[] = [
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Landing Page',
    `- [Homepage](${origin}/): ${company.slogan || company.name}`,
  ];
  if (faqs.length > 0) {
    lines.push('', '## Key FAQs');
    for (const f of faqs) {
      lines.push(`- **${f.question}**: ${f.answer}`);
    }
  }
  lines.push('', '## Full index', `- [llms-full.txt](${origin}/llms-full.txt): Expanded excerpts for AI retrieval.`, '', '## Sitemap', `- [XML Sitemap](${origin}/sitemap.xml)`, '');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'CDN-Cache-Control': 'public, max-age=3600' },
  });
};
