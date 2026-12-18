import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';
import { buildSitemapResponse, type SitemapSourceItem } from '@/core/seo/sitemap-builder';
import { loadDocPages, loadQuestions } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const raw: SitemapSourceItem[] = [];

  for (const locale of locales) {
    for (const sp of [
      { path: '/', priority: '1.0' },
      { path: '/docs', priority: '0.9' },
      { path: '/questions', priority: '0.9' },
      { path: '/glossary', priority: '0.8' },
    ]) {
      raw.push({ restPath: sp.path, locale, groupKey: `static:${sp.path}`, priority: sp.priority, robots: 'index,follow' });
    }
    const [docs, qs] = await Promise.all([loadDocPages(locale).catch(() => []), loadQuestions(locale).catch(() => [])]);
    for (const d of docs) if (d.slug) raw.push({ restPath: `/docs/${d.slug}`, locale, groupKey: `doc:${d.slug}`, priority: '0.8', robots: 'index,follow' });
    for (const q of qs) if (q.slug) raw.push({ restPath: `/questions/${q.slug}`, locale, groupKey: `qa:${q.slug}`, priority: '0.8', robots: 'index,follow' });
  }

  return buildSitemapResponse(raw, origin, defaultLocale);
};
