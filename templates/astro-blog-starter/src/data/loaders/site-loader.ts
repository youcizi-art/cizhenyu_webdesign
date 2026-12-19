/**
 * 独立博客双模数据加载器（Mock seed/*.json 与 CMS /api/p/* 同构）。
 */
import companySeed from '@seed/company_info.json';
import articleSeed from '@seed/article.json';
import navMenuItemSeed from '@seed/nav_menu_item.json';
import {
  cmsFetchData,
  cmsSubmitForm,
  collectionFullPath,
  normalizeEntityRow,
  resolveMediaUrl,
  type PublicListPayload,
} from '@/core/cms/client';
import { getDataSourceMode, getSiteConfig } from '@/core/cms/runtime-env';
import { getDefaultLocale, normalizeLocaleCode } from '@/core/i18n/locale';

interface SeedEntry {
  languageGroupKey: string;
  locales: Record<string, Record<string, unknown>>;
}

interface SeedDocument {
  collectionSlug: string;
  items: SeedEntry[];
}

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

function pickSeedLocaleRow(localesMap: Record<string, Record<string, unknown>>, locale: string) {
  const code = normalizeLocaleCode(locale);
  const def = getDefaultLocale();
  return localesMap[code] ?? localesMap[def] ?? Object.values(localesMap)[0] ?? {};
}

function extractSeedRows(doc: SeedDocument, locale: string): Array<Record<string, unknown>> {
  return (doc.items || []).map((item) => ({
    languageGroupKey: item.languageGroupKey,
    ...pickSeedLocaleRow(item.locales || {}, locale),
  }));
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

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const row = extractSeedRows(companySeed as unknown as SeedDocument, loc)[0] || {};
  const fallback: CompanyProfile = {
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
  if (getDataSourceMode() === 'mock') return fallback;

  const path = collectionFullPath('settings', 'company_info');
  const raw = await cmsFetchData<Record<string, unknown>>(`data/${path}/single`, { locale: loc });
  const cmsRow = normalizeEntityRow<Record<string, unknown>>(raw);
  return {
    name: String(cmsRow.company_name || fallback.name),
    slogan: String(cmsRow.slogan || fallback.slogan),
    summary: String(cmsRow.summary || fallback.summary),
    short_answer: String(cmsRow.short_answer || cmsRow.summary || fallback.short_answer),
    email: String(cmsRow.email || fallback.email),
    about_content: String(cmsRow.about_content || fallback.about_content || ''),
    logo: resolveMediaUrl(cmsRow.logo) || fallback.logo,
    og_image: resolveMediaUrl(cmsRow.og_image) || fallback.og_image,
    robots_directive: String(cmsRow.robots_directive || '').trim() || fallback.robots_directive,
  };
}

export async function loadArticles(locale: string): Promise<BlogArticle[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(articleSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'article');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
      locale: loc,
      page: 1,
      pageSize: 60,
    });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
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
