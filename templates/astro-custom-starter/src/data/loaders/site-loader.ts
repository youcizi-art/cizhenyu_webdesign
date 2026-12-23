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
  seo_title?: string;
  seo_description?: string;
  og_image?: string;
  robots_directive?: string;
}

export interface CustomArticle {
  slug: string;
  title: string;
  author: string;
  summary: string;
  short_answer?: string;
  content: string;
  published_at: string;
  seo_title?: string;
  seo_description?: string;
  robots_directive?: string;
}

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
    name: String(row.company_name || row.name || 'Custom Studio Site'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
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

function mapPageRow(row: Record<string, unknown>): CustomPageItem {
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

function mapArticleRow(row: Record<string, unknown>): CustomArticle {
  return {
    slug: String(row.slug || row.url_slug || ''),
    title: String(row.title || ''),
    author: String(row.author || ''),
    summary: String(row.summary || row.excerpt || ''),
    short_answer: String(row.short_answer || '').trim() || undefined,
    content: String(row.content || ''),
    published_at: String(row.published_at || row.publishedAt || row.updated_at || '').slice(0, 10),
    seo_title: String(row.seo_title || '').trim() || undefined,
    seo_description: String(row.seo_description || '').trim() || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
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

export async function loadPages(locale: string): Promise<CustomPageItem[]> {
  const rows = await fetchList('content', 'page', normalizeLocaleCode(locale), 50);
  return rows.map(mapPageRow);
}

export async function loadPageBySlug(locale: string, slug: string): Promise<CustomPageItem | null> {
  return (await loadPages(locale)).find((p) => p.slug === slug) ?? null;
}

export async function loadArticles(locale: string): Promise<CustomArticle[]> {
  const rows = await fetchList('content', 'article', normalizeLocaleCode(locale), 60);
  return rows
    .map(mapArticleRow)
    .filter((a) => a.slug)
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<CustomArticle | null> {
  return (await loadArticles(locale)).find((a) => a.slug === slug) ?? null;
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
