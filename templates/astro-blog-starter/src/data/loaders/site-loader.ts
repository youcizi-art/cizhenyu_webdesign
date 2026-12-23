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
import { normalizeLocaleCode } from '@/core/i18n/locale';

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

export interface BlogArticle {
  slug: string;
  title: string;
  author: string;
  summary: string;
  short_answer?: string;
  content: string;
  cover?: string;
  category: string;
  tags: string[];
  reading_time: number;
  featured?: boolean;
  published_at: string;
  languageGroupKey?: string;
  seo_title?: string;
  seo_description?: string;
  robots_directive?: string;
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  if (typeof raw === 'string') {
    return raw
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
    name: String(row.company_name || row.name || 'Signal & Craft'),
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

function mapArticleRow(row: Record<string, unknown>): BlogArticle {
  const content = String(row.content || '');
  const wordEstimate = Math.max(1, Math.round(content.replace(/<[^>]+>/g, ' ').length / 450));
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    author: String(row.author || 'Editorial Author'),
    summary: String(row.summary || row.excerpt || ''),
    short_answer: String(row.short_answer || '').trim() || undefined,
    content,
    cover: resolveMediaUrl(row.cover) || undefined,
    category: String(row.category || row.content_type || 'Essays').trim(),
    tags: parseTags(row.tags),
    reading_time: Number(row.reading_time) || wordEstimate,
    featured: Boolean(row.featured),
    published_at: String(row.published_at || row.publishedAt || row.updated_at || '2026-01-15').slice(0, 10),
    languageGroupKey: String(row.languageGroupKey || row.language_group_key || row.slug || ''),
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

export async function loadArticles(locale: string): Promise<BlogArticle[]> {
  const rows = await fetchList('content', 'article', normalizeLocaleCode(locale), 60);
  return rows.map(mapArticleRow).sort((a, b) => b.published_at.localeCompare(a.published_at));
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<BlogArticle | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

export async function loadAllTags(locale: string): Promise<Array<{ tag: string; count: number }>> {
  const articles = await loadArticles(locale);
  const map = new Map<string, number>();
  for (const a of articles) {
    for (const t of a.tags) {
      map.set(t, (map.get(t) || 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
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
        row.hrefRaw === '/' ? '' : row.hrefRaw.startsWith('/') ? row.hrefRaw : `/${row.hrefRaw}`;
      return { key: row.key, label: row.label, href: `/${loc}${sub}` };
    });
}

export async function submitNewsletterSubscriber(payload: {
  email: string;
  name?: string;
  source?: string;
}): Promise<{ ok: boolean; msg: string; mode: 'mock' | 'cms' }> {
  if (getDataSourceMode() === 'mock') {
    return { ok: true, mode: 'mock', msg: 'Subscribed in preview mode.' };
  }
  const res = await cmsSubmitForm('business', 'subscriber', {
    name: payload.name?.trim() || 'Newsletter Subscriber',
    email: payload.email.trim(),
    message: 'Newsletter subscription',
    source: payload.source || 'blog',
  });
  return { ...res, mode: 'cms' };
}
