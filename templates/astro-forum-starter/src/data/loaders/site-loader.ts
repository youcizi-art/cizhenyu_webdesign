import companySeed from '@seed/company_info.json';
import categorySeed from '@seed/content_category.json';
import threadSeed from '@seed/thread.json';
import replySeed from '@seed/reply.json';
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

export interface ForumBoard {
  slug: string;
  name: string;
  sort_order: number;
}

export interface ForumThread {
  slug: string;
  title: string;
  category_slug: string;
  author_name: string;
  content: string;
  is_pinned: boolean;
  reply_count: number;
  created_date: string;
}

export interface ForumReply {
  id: string;
  target_slug: string;
  author_name: string;
  content: string;
  created_date: string;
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
    name: String(row.company_name || row.name || 'CraftCircle Forum'),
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

export async function loadBoards(locale: string): Promise<ForumBoard[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(categorySeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('content', 'content_category')}`, { locale: loc, page: 1, pageSize: 20 })).list || []).map((x) => normalizeEntityRow(x));
  return rows.map((r) => ({ slug: String(r.slug || ''), name: String(r.name || ''), sort_order: Number(r.sort_order) || 0 })).sort((a, b) => a.sort_order - b.sort_order);
}

export async function loadThreads(locale: string): Promise<ForumThread[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(threadSeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('community', 'thread')}`, { locale: loc, page: 1, pageSize: 60 })).list || []).map((x) => normalizeEntityRow(x));
  return rows
    .map((r) => ({
      slug: String(r.slug || ''),
      title: String(r.title || ''),
      category_slug: String(r.category_slug || 'general'),
      author_name: String(r.author_name || 'Member'),
      content: String(r.content || ''),
      is_pinned: Boolean(r.is_pinned),
      reply_count: Number(r.reply_count) || 0,
      created_date: String(r.created_date || '2026-04-14'),
    }))
    .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));
}

export async function loadThreadBySlug(locale: string, slug: string): Promise<ForumThread | null> {
  return (await loadThreads(locale)).find((t) => t.slug === slug) ?? null;
}

export async function loadRepliesForThread(locale: string, targetSlug: string): Promise<ForumReply[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(replySeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('community', 'reply')}`, { locale: loc, page: 1, pageSize: 100 })).list || []).map((x) => normalizeEntityRow(x));
  return rows
    .filter((r) => String(r.target_slug || '') === targetSlug)
    .map((r, idx) => ({
      id: String(r.id || idx),
      target_slug: String(r.target_slug || ''),
      author_name: String(r.author_name || 'Member'),
      content: String(r.content || ''),
      created_date: String(r.created_date || '2026-04-14'),
    }));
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
