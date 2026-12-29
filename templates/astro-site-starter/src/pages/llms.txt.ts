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
    `# ${company.name}`,
    '',
    `> ${company.short_answer || company.summary}`,
    '',
    '## Core Pages',
    `- [Home](${origin}${buildLocalizedPath(primaryLocale, '/')}): ${company.slogan || company.name}`,
    `- [Products](${origin}${buildLocalizedPath(primaryLocale, '/products')}): Full product catalog and technical specifications.`,
    `- [Cases](${origin}${buildLocalizedPath(primaryLocale, '/cases')}): Customer case studies and measurable outcomes.`,
    `- [Industries](${origin}${buildLocalizedPath(primaryLocale, '/industries')}): Vertical solutions by industry.`,
    `- [Insights](${origin}${buildLocalizedPath(primaryLocale, '/articles')}): Engineering guides and application notes.`,
    `- [FAQ](${origin}${buildLocalizedPath(primaryLocale, '/faq')}): Procurement and technical Q&A.`,
    `- [About](${origin}${buildLocalizedPath(primaryLocale, '/about')}): Corporate profile and manufacturing capabilities.`,
    `- [Contact](${origin}${buildLocalizedPath(primaryLocale, '/contact')}): Direct engineering inquiry and RFQ portal.`,
  ];

  if (products.length > 0) {
    lines.push('', '## Featured Products');
    for (const p of products) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/products/${p.slug}`)}`;
      lines.push(`- [${p.title}](${link}): ${p.short_answer || p.summary}`);
    }
  }

  if (articles.length > 0) {
    lines.push('', '## Technical Guides');
    for (const a of articles) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/articles/${a.slug}`)}`;
      lines.push(`- [${a.title}](${link}): ${a.short_answer || a.summary}`);
    }
  }

  if (cases.length > 0) {
    lines.push('', '## Case Studies');
    for (const c of cases.slice(0, 12)) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/cases/${c.slug}`)}`;
      lines.push(`- [${c.title}](${link}): ${c.short_answer || c.summary}`);
    }
  }

  if (industries.length > 0) {
    lines.push('', '## Industries');
    for (const ind of industries.slice(0, 12)) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/industries/${ind.slug}`)}`;
      lines.push(`- [${ind.title}](${link}): ${ind.short_answer || ind.summary}`);
    }
  }

  if (pages.length > 0) {
    lines.push('', '## Topic Pages');
    for (const page of pages.slice(0, 12)) {
      const link = `${origin}${buildLocalizedPath(primaryLocale, `/p/${page.slug}`)}`;
      lines.push(`- [${page.title}](${link}): ${page.short_answer || page.summary}`);
    }
  }

  if (faqs.length > 0) {
    lines.push('', '## Key Facts & FAQs');
    for (const f of faqs) {
      lines.push(`- **${f.question}**: ${f.answer}`);
    }
  }

  lines.push('', '## Supported Languages');
  for (const code of locales) {
    lines.push(`- [${code}](${origin}${buildLocalizedPath(code, '/')})`);
  }

  lines.push(
    '',
    '## Full index',
    `- [llms-full.txt](${origin}/llms-full.txt): Expanded product, article, case and FAQ excerpts for AI retrieval.`,
    '',
    '## Sitemap',
    `- [XML Sitemap](${origin}/sitemap.xml)`,
    ''
  );

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'CDN-Cache-Control': 'public, max-age=3600',
    },
  });
};
