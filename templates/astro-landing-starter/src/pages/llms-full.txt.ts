import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale } from '@/core/i18n/locale';
import { loadCompanyProfile, loadFaqs } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function clip(text: string, max = 1200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locale = getDefaultLocale();
  const [company, faqs] = await Promise.all([loadCompanyProfile(locale), loadFaqs(locale)]);

  const lines = [
    `# ${company.name} — full AI index`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    company.summary ? clip(company.summary, 800) : '',
    '',
    `- Home: ${origin}/`,
    `- Compact index: ${origin}/llms.txt`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
  ].filter((line, i, arr) => !(line === '' && arr[i - 1] === ''));

  if (faqs.length > 0) {
    lines.push('## FAQs');
    for (const f of faqs) {
      lines.push(`### ${f.question}`, '', clip(f.answer), '');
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
