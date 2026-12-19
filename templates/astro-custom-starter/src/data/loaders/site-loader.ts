import companySeed from '@seed/company_info.json';
import contentBlockSeed from '@seed/content_block.json';
import pageSeed from '@seed/page.json';
import navMenuItemSeed from '@seed/nav_menu_item.json';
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

export interface ContentBlockItem {
  block_key: string;
  title: string;
  subtitle: string;
  cta_label?: string;
  cta_url?: string;
  extra_json?: Record<string, unknown>;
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

export async function loadContentBlocks(locale: string): Promise<Record<string, ContentBlockItem>> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(contentBlockSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'content_block');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
      locale: loc,
      page: 1,
      pageSize: 30,
    });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  const map: Record<string, ContentBlockItem> = {};
  for (const r of rows) {
    const key = String(r.block_key || '').trim();
    if (!key) continue;
    map[key] = {
      block_key: key,
      title: String(r.title || ''),
      subtitle: String(r.subtitle || ''),
      cta_label: String(r.cta_label || '').trim() || undefined,
      cta_url: String(r.cta_url || '').trim() || undefined,
      extra_json:
        r.extra_json && typeof r.extra_json === 'object'
          ? (r.extra_json as Record<string, unknown>)
          : undefined,
    };
  }
  return map;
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

function navItemsFromConfig(locale: string): Array<{ key: string; label: string; href: string }> {
  const cfg = getSiteConfig();
  const loc = normalizeLocaleCode(locale);
  return (cfg.navigation || []).map((item) => {
    const labels = item.labels as Record<string, string>;
    const label = labels[loc] || labels['en-US'] || Object.values(labels)[0] || item.key;
    const sub = item.href === '/' ? '' : item.href;
    return {
      key: item.key,
      label,
      href: `/${loc}${sub}`,
    };
  });
}

function navItemsFromSeed(locale: string): Array<{ key: string; label: string; href: string }> {
  const loc = normalizeLocaleCode(locale);
  const rows = extractSeedRows(navMenuItemSeed as unknown as SeedDocument, loc)
    .map((row) => ({
      key: String(row.menu_key || row.href || row.label || '').trim() || 'nav',
      label: String(row.label || '').trim(),
      hrefRaw: String(row.href || '/').trim() || '/',
      sort: Number(row.sort_order ?? 0),
    }))
    .filter((row) => row.label)
    .sort((a, b) => a.sort - b.sort);
  return rows.map((row) => {
    const sub = row.hrefRaw === '/' ? '' : row.hrefRaw.startsWith('/') ? row.hrefRaw : `/${row.hrefRaw}`;
    return {
      key: row.key,
      label: row.label,
      href: `/${loc}${sub}`,
    };
  });
}

/**
 * 导航单源：mock 优先读 seed/nav_menu_item；空则回退 site.config.navigation。
 * CMS 同步模式下仍同步可读 seed/config。
 */
export function loadNavItems(locale: string): Array<{ key: string; label: string; href: string }> {
  if (getDataSourceMode() === 'mock') {
    const fromSeed = navItemsFromSeed(locale);
    return fromSeed.length ? fromSeed : navItemsFromConfig(locale);
  }
  const fromSeed = navItemsFromSeed(locale);
  return fromSeed.length ? fromSeed : navItemsFromConfig(locale);
}
