/**
 * 站点数据入口（单一路径）：
 * 一律经 cmsFetchData / cmsSubmitForm。
 * mock → seed 本地数据源；cms → Service Binding（优先）或 PUBLIC_CMS_API_BASE 兜底。
 */
import {
  cmsFetchData,
  cmsSubmitForm,
  collectionFullPath,
  normalizeEntityRow,
  resolveMediaUrl,
  type PublicListPayload,
} from '@/core/cms/client';
import { getDataSourceMode } from '@/core/cms/runtime-env';
import { buildLocalizedPath, normalizeLocaleCode } from '@/core/i18n/locale';

export interface CompanyProfile {
  name: string;
  slogan: string;
  summary: string;
  short_answer: string;
  email: string;
  about_content?: string;
  logo?: string;
  og_image?: string;
  robots_directive?: string;
}

export interface NewsChannel {
  slug: string;
  name: string;
  sort_order: number;
}

export interface NewsArticle {
  slug: string;
  title: string;
  author: string;
  channel: string;
  summary: string;
  short_answer?: string;
  content: string;
  published_at: string;
  featured?: boolean;
  cover?: string;
}

export interface FlashNewsItem {
  id: string;
  title: string;
  summary: string;
  channel: string;
  is_breaking: boolean;
  published_time: string;
}

export interface ContentBlockItem {
  block_key: string;
  title: string;
  subtitle: string;
  cta_label?: string;
  cta_url?: string;
  extra_json?: Record<string, unknown>;
}

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
    name: String(row.company_name || row.name || 'PulseWire Briefing'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    about_content: String(row.about_content || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
}

function mapChannelRow(row: Record<string, unknown>): NewsChannel {
  return {
    slug: String(row.slug || ''),
    name: String(row.name || ''),
    sort_order: Number(row.sort_order) || 0,
  };
}

function mapArticleRow(row: Record<string, unknown>): NewsArticle {
  return {
    slug: String(row.slug || row.id || ''),
    title: String(row.title || ''),
    author: String(row.author || 'News Desk'),
    channel: String(row.channel || row.content_type || 'Industry'),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || '').trim() || undefined,
    content: String(row.content || ''),
    published_at: String(row.published_at || row.publishedAt || '2026-04-14').slice(0, 10),
    featured: Boolean(row.featured),
    cover: resolveMediaUrl(row.cover) || undefined,
  };
}

function mapFlashNewsRow(row: Record<string, unknown>, idx: number): FlashNewsItem {
  return {
    id: String(row.id || row.languageGroupKey || idx),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    channel: String(row.channel || 'Market'),
    is_breaking: Boolean(row.is_breaking),
    published_time: String(row.published_time || '10:30'),
  };
}

function mapContentBlockRow(row: Record<string, unknown>): ContentBlockItem | null {
  const key = String(row.block_key || '').trim();
  if (!key) return null;
  return {
    block_key: key,
    title: String(row.title || ''),
    subtitle: String(row.subtitle || ''),
    cta_label: String(row.cta_label || '').trim() || undefined,
    cta_url: String(row.cta_url || '').trim() || undefined,
    extra_json:
      row.extra_json && typeof row.extra_json === 'object'
        ? (row.extra_json as Record<string, unknown>)
        : undefined,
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

export async function loadContentBlocks(locale: string): Promise<Record<string, ContentBlockItem>> {
  const loc = normalizeLocaleCode(locale);
  const rows = await fetchList('content', 'content_block', loc, 30);
  const map: Record<string, ContentBlockItem> = {};
  for (const r of rows) {
    const item = mapContentBlockRow(r);
    if (!item) continue;
    map[item.block_key] = item;
  }
  return map;
}

export async function loadChannels(locale: string): Promise<NewsChannel[]> {
  const rows = await fetchList('content', 'content_category', normalizeLocaleCode(locale), 20);
  return rows.map(mapChannelRow).sort((a, b) => a.sort_order - b.sort_order);
}

export async function loadArticles(locale: string): Promise<NewsArticle[]> {
  const rows = await fetchList('content', 'article', normalizeLocaleCode(locale), 60);
  return rows.map(mapArticleRow).sort((a, b) => b.published_at.localeCompare(a.published_at));
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<NewsArticle | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

export async function loadFlashNews(locale: string): Promise<FlashNewsItem[]> {
  const rows = await fetchList('content', 'flash_news', normalizeLocaleCode(locale), 40);
  return rows.map(mapFlashNewsRow);
}

export interface PageItem {
  slug: string;
  title: string;
  summary: string;
  content?: string;
  short_answer?: string;
  seo_title?: string;
  seo_description?: string;
  robots_directive?: string;
  og_image?: string;
}

function mapPageRow(row: Record<string, unknown>): PageItem {
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    content: String(row.content || '').trim() || undefined,
    short_answer: String(row.short_answer || '').trim() || undefined,
    seo_title: String(row.seo_title || '').trim() || undefined,
    seo_description: String(row.seo_description || '').trim() || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
  };
}

export async function loadPages(locale: string): Promise<PageItem[]> {
  const rows = await fetchList('content', 'page', normalizeLocaleCode(locale), 40);
  return rows.map(mapPageRow).filter((p) => p.slug);
}

export async function loadPageBySlug(locale: string, slug: string): Promise<PageItem | null> {
  const needle = String(slug || '').trim().toLowerCase();
  if (!needle) return null;
  const items = await loadPages(locale);
  return items.find((p) => p.slug.toLowerCase() === needle) ?? null;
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

export async function submitNewsletterSubscriber(payload: {
  email: string;
  name?: string;
  source?: string;
}): Promise<{ ok: boolean; msg: string; mode: 'mock' | 'cms' }> {
  const mode = getDataSourceMode();
  const res = await cmsSubmitForm('business', 'subscriber', {
    name: payload.name?.trim() || 'Briefing Subscriber',
    email: payload.email.trim(),
    message: 'Daily briefing subscription',
    source: payload.source || 'news',
  });
  return { ...res, mode };
}
