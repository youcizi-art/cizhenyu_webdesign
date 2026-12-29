import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import {
  loadArticles,
  loadCaseStudies,
  loadCompanyProfile,
  loadFaqs,
  loadIndustries,
  loadPages,
  loadProducts,
} from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function clip(text: string, max = 1200) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const primaryLocale = getDefaultLocale();
  const locales = getSupportedLocales();

  const [company, products, articles, faqs, cases, industries, pages] = await Promise.all([
    loadCompanyProfile(primaryLocale),
    loadProducts(primaryLocale).catch(() => []),
    loadArticles(primaryLocale).catch(() => []),
    loadFaqs(primaryLocale).catch(() => []),
    loadCaseStudies(primaryLocale).catch(() => []),
    loadIndustries(primaryLocale).catch(() => []),
    loadPages(primaryLocale).catch(() => []),
  ]);

  const lines: string[] = [
    `# ${company.name} — full AI index`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Organization',
    `- Name: ${company.name}`,
    company.slogan ? `- Slogan: ${company.slogan}` : '',
    company.summary ? `- Summary: ${clip(company.summary, 800)}` : '',
    company.email ? `- Email: ${company.email}` : '',
    company.phone ? `- Phone: ${company.phone}` : '',
    company.address ? `- Address: ${company.address}` : '',
    `- Home: ${origin}${buildLocalizedPath(primaryLocale, '/')}`,
    `- Compact index: ${origin}/llms.txt`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '',
    '## Core Pages',
    `- [Home](${origin}${buildLocalizedPath(primaryLocale, '/')}): ${company.slogan || company.name}`,
    `- [Products](${origin}${buildLocalizedPath(primaryLocale, '/products')})`,
    `- [Cases](${origin}${buildLocalizedPath(primaryLocale, '/cases')})`,
    `- [Industries](${origin}${buildLocalizedPath(primaryLocale, '/industries')})`,
    `- [Insights](${origin}${buildLocalizedPath(primaryLocale, '/articles')})`,
    `- [FAQ](${origin}${buildLocalizedPath(primaryLocale, '/faq')})`,
    `- [About](${origin}${buildLocalizedPath(primaryLocale, '/about')})`,
    `- [Contact](${origin}${buildLocalizedPath(primaryLocale, '/contact')})`,
  ].filter((line) => line !== '');

  if (products.length > 0) {
    lines.push('', '## Products');
    for (const p of products) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/products/${p.slug}`)}`;
      const body = clip(p.short_answer || p.summary || p.title, 900);
      lines.push(`### ${p.title}`, '', body, '', `- URL: ${link}`, '');
    }
  }

  if (industries.length > 0) {
    lines.push('', '## Industries / Solutions');
    for (const ind of industries) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/industries/${ind.slug}`)}`;
      lines.push(
        `### ${ind.title}`,
        '',
        clip(ind.short_answer || ind.summary || ind.title, 900),
        '',
        `- URL: ${link}`,
        ''
      );
    }
  }

  if (cases.length > 0) {
    lines.push('', '## Case Studies');
    for (const c of cases) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/cases/${c.slug}`)}`;
      lines.push(
        `### ${c.title}`,
        '',
        clip(c.short_answer || c.summary || c.title, 900),
        '',
        `- URL: ${link}`,
        ''
      );
    }
  }

  if (articles.length > 0) {
    lines.push('', '## Articles');
    for (const a of articles) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/articles/${a.slug}`)}`;
      lines.push(
        `### ${a.title}`,
        '',
        clip(a.short_answer || a.summary || a.title, 900),
        '',
        `- URL: ${link}`,
        ''
      );
    }
  }

  if (pages.length > 0) {
    lines.push('', '## Topic Pages');
    for (const page of pages) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/p/${page.slug}`)}`;
      lines.push(
        `### ${page.title}`,
        '',
        clip(page.short_answer || page.summary || page.title, 900),
        '',
        `- URL: ${link}`,
        ''
      );
    }
  }

  if (faqs.length > 0) {
    lines.push('', '## FAQs');
    for (const f of faqs) {
      lines.push(`### ${f.question}`, '', clip(f.answer, 1200), '');
    }
  }

  lines.push('', '## Supported Languages');
  for (const code of locales) {
    lines.push(`- [${code}](${origin}${buildLocalizedPath(code, '/')})`);
  }
  lines.push('');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'CDN-Cache-Control': 'public, max-age=3600',
    },
  });
};
