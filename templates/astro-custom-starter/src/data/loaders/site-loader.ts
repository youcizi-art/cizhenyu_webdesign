import companySeed from '@seed/company_info.json';
import pageSeed from '@seed/page.json';
import { cmsFetchData, collectionFullPath, normalizeEntityRow, resolveMediaUrl, type PublicListPayload } from '@/core/cms/client';
import { getDataSourceMode, getSiteConfig } from '@/core/cms/runtime-env';
import { getDefaultLocale, normalizeLocaleCode } from '@/core/i18n/locale';

interface SeedDocument {
  collectionSlug: string;
  items: Array<{ languageGroupKey: string; locales: Record<string, Record<string, unknown>> }>;
}

export interface CompanyProfile {
  name: string;
  slogan: string;
  summary: string;
  short_answer: string;
  email: string;
  logo?: string;
  og_image?: string;
  robots_directive?: string;
}

export interface CustomPageItem {
  slug: string;
  title: string;
  summary: string;
  content: string;
}

function extractSeedRows(doc: SeedDocument, locale: string): Array<Record<string, unknown>> {
  const code = normalizeLocaleCode(locale);
  const def = getDefaultLocale();
  return (doc.items || []).map((item) => ({
    languageGroupKey: item.languageGroupKey,
    ...(item.locales?.[code] ?? item.locales?.[def] ?? Object.values(item.locales || {})[0] ?? {}),
  }));
}

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const row = extractSeedRows(companySeed as unknown as SeedDocument, loc)[0] || {};
  const fallback: CompanyProfile = {
    name: String(row.company_name || row.name || 'Custom Studio Site'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
  if (getDataSourceMode() === 'mock') return fallback;
  const raw = await cmsFetchData<Record<string, unknown>>(`data/${collectionFullPath('settings', 'company_info')}/single`, { locale: loc });
  const cmsRow = normalizeEntityRow<Record<string, unknown>>(raw);
  return { ...fallback, name: String(cmsRow.company_name || fallback.name) };
}

export async function loadPages(locale: string): Promise<CustomPageItem[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(pageSeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('content', 'page')}`, { locale: loc, page: 1, pageSize: 50 })).list || []).map((x) => normalizeEntityRow(x));
  return rows.map((r) => ({
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    summary: String(r.summary || ''),
    content: String(r.content || ''),
  }));
}

export async function loadPageBySlug(locale: string, slug: string): Promise<CustomPageItem | null> {
  return (await loadPages(locale)).find((p) => p.slug === slug) ?? null;
}

export function loadNavItems(locale: string): Array<{ key: string; label: string; href: string }> {
  const cfg = getSiteConfig();
  const loc = normalizeLocaleCode(locale);
  return (cfg.navigation || []).map((item) => {
    const labels = item.labels as Record<string, string>;
    const sub = item.href === '/' ? '' : item.href;
    return { key: item.key, label: labels[loc] || labels['en-US'] || item.key, href: `/${loc}${sub}` };
  });
}
