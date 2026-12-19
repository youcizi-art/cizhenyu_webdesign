/**
 * 资讯门户 / 行业媒体双模数据加载器。
 */
import companySeed from '@seed/company_info.json';
import contentBlockSeed from '@seed/content_block.json';
import categorySeed from '@seed/content_category.json';
import articleSeed from '@seed/article.json';
import flashSeed from '@seed/flash_news.json';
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

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const row = extractSeedRows(companySeed as unknown as SeedDocument, loc)[0] || {};
  const fallback: CompanyProfile = {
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

export async function loadChannels(locale: string): Promise<NewsChannel[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(categorySeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'content_category');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 20 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows
    .map((r) => ({
      slug: String(r.slug || ''),
      name: String(r.name || ''),
      sort_order: Number(r.sort_order) || 0,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

export async function loadArticles(locale: string): Promise<NewsArticle[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(articleSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'article');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 60 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows
    .map((r) => ({
      slug: String(r.slug || r.id || ''),
      title: String(r.title || ''),
      author: String(r.author || 'News Desk'),
      channel: String(r.channel || r.content_type || 'Industry'),
      summary: String(r.summary || ''),
      short_answer: String(r.short_answer || '').trim() || undefined,
      content: String(r.content || ''),
      published_at: String(r.published_at || r.publishedAt || '2026-04-14').slice(0, 10),
      featured: Boolean(r.featured),
      cover: resolveMediaUrl(r.cover) || undefined,
    }))
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<NewsArticle | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

export async function loadFlashNews(locale: string): Promise<FlashNewsItem[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(flashSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'flash_news');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 40 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows.map((r, idx) => ({
    id: String(r.id || r.languageGroupKey || idx),
    title: String(r.title || ''),
    summary: String(r.summary || ''),
    channel: String(r.channel || 'Market'),
    is_breaking: Boolean(r.is_breaking),
    published_time: String(r.published_time || '10:30'),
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

export async function submitNewsletterSubscriber(payload: {
  email: string;
  name?: string;
  source?: string;
}): Promise<{ ok: boolean; msg: string; mode: 'mock' | 'cms' }> {
  if (getDataSourceMode() === 'mock') {
    return { ok: true, mode: 'mock', msg: 'Subscribed to daily briefing (preview mode).' };
  }
  const res = await cmsSubmitForm('business', 'subscriber', {
    name: payload.name?.trim() || 'Briefing Subscriber',
    email: payload.email.trim(),
    message: 'Daily briefing subscription',
    source: payload.source || 'news',
  });
  return { ...res, mode: 'cms' };
}
