/**
 * 站点数据入口（单一路径）：
 * 一律经 cmsFetchData。
 * mock → seed 本地数据源；cms → Service Binding（优先）或 PUBLIC_CMS_API_BASE 兜底。
 */
import {
  cmsFetchData,
  collectionFullPath,
  normalizeEntityRow,
  resolveMediaUrl,
  type PublicListPayload,
} from '@/core/cms/client';
import { buildLocalizedPath, normalizeLocaleCode } from '@/core/i18n/locale';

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

export interface ForumPageItem {
  slug: string;
  title: string;
  summary: string;
  content: string;
  seo_title?: string;
  seo_description?: string;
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

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
    name: String(row.company_name || row.name || 'CraftCircle Forum'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
}

function mapBoardRow(row: Record<string, unknown>): ForumBoard {
  return {
    slug: String(row.slug || ''),
    name: String(row.name || ''),
    sort_order: Number(row.sort_order) || 0,
  };
}

function mapThreadRow(row: Record<string, unknown>): ForumThread {
  return {
    slug: String(row.slug || ''),
    title: String(row.title || ''),
    category_slug: String(row.category_slug || 'general'),
    author_name: String(row.author_name || 'Member'),
    content: String(row.content || ''),
    is_pinned: Boolean(row.is_pinned),
    reply_count: Number(row.reply_count) || 0,
    created_date: String(row.created_date || '2026-04-14'),
  };
}

function mapReplyRow(row: Record<string, unknown>, idx: number): ForumReply {
  return {
    id: String(row.id || idx),
    target_slug: String(row.target_slug || ''),
    author_name: String(row.author_name || 'Member'),
    content: String(row.content || ''),
    created_date: String(row.created_date || '2026-04-14'),
  };
}

async function fetchList(
  group: string,
  logical: string,
  locale: string,
  pageSize = 50,
): Promise<Array<Record<string, unknown>>> {
  const path = collectionFullPath(group, logical);
  const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
    locale,
    page: 1,
    pageSize,
  });
  return (payload.list || []).map((item) => normalizeEntityRow(item));
}

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const path = collectionFullPath('settings', 'company_info');
  const raw = await cmsFetchData<Record<string, unknown>>(`data/${path}/single`, { locale: loc });
  return mapCompanyRow(normalizeEntityRow(raw));
}

export async function loadBoards(locale: string): Promise<ForumBoard[]> {
  const rows = await fetchList('content', 'content_category', normalizeLocaleCode(locale), 20);
  return rows.map(mapBoardRow).sort((a, b) => a.sort_order - b.sort_order);
}

export async function loadThreads(locale: string): Promise<ForumThread[]> {
  const rows = await fetchList('community', 'thread', normalizeLocaleCode(locale), 60);
  return rows.map(mapThreadRow).sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));
}

export async function loadThreadBySlug(locale: string, slug: string): Promise<ForumThread | null> {
  return (await loadThreads(locale)).find((t) => t.slug === slug) ?? null;
}

export async function loadRepliesForThread(locale: string, targetSlug: string): Promise<ForumReply[]> {
  const rows = await fetchList('community', 'reply', normalizeLocaleCode(locale), 100);
  return rows.filter((r) => String(r.target_slug || '') === targetSlug).map(mapReplyRow);
}

function mapPageRow(row: Record<string, unknown>): ForumPageItem {
  return {
    slug: String(row.slug || ''),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    content: String(row.content || ''),
    seo_title: String(row.seo_title || '').trim() || undefined,
    seo_description: String(row.seo_description || '').trim() || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
}

export async function loadPages(locale: string): Promise<ForumPageItem[]> {
  const rows = await fetchList('content', 'page', normalizeLocaleCode(locale), 50);
  return rows.map(mapPageRow).filter((p) => p.slug);
}

export async function loadPageBySlug(locale: string, slug: string): Promise<ForumPageItem | null> {
  return (await loadPages(locale)).find((p) => p.slug === slug) ?? null;
}

/** 导航：settings/nav_menu_item（本地 seed 或线上 CMS，同一客户端） */
export async function loadNavItems(
  locale: string,
): Promise<Array<{ key: string; label: string; href: string }>> {
  const loc = normalizeLocaleCode(locale);
  const rows = await fetchList('settings', 'nav_menu_item', loc);
  return rows
    .map((row) => ({
      key: String(row.menu_key || row.href || row.label || '').trim() || 'nav',
      label: String(row.label || '').trim(),
      hrefRaw: String(row.href || '/').trim() || '/',
      sort: Number(row.sort_order ?? 0),
    }))
    .filter((row) => row.label)
    .sort((a, b) => a.sort - b.sort)
    .map((row) => {
      const sub =
        row.hrefRaw === '/'
          ? '/'
          : row.hrefRaw.startsWith('/')
            ? row.hrefRaw
            : `/${row.hrefRaw}`;
      return { key: row.key, label: row.label, href: buildLocalizedPath(loc, sub) };
    });
}
