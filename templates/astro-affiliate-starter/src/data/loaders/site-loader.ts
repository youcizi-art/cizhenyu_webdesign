/**
 * 联盟营销 / 评测导购双模数据加载器。
 */
import companySeed from '@seed/company_info.json';
import contentBlockSeed from '@seed/content_block.json';
import offerSeed from '@seed/offer.json';
import roundupSeed from '@seed/roundup.json';
import articleSeed from '@seed/article.json';
import faqSeed from '@seed/faq.json';
import navMenuItemSeed from '@seed/nav_menu_item.json';
import {
  cmsFetchData,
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

export interface OfferItem {
  slug: string;
  title: string;
  brand: string;
  badge_label?: string;
  rating: number;
  price_text: string;
  merchant_name: string;
  coupon_code?: string;
  cta_text?: string;
  affiliate_url: string;
  cover?: string;
  pros: string[];
  cons: string[];
  specs: Array<{ label: string; value: string }>;
  verdict: string;
  short_answer?: string;
  content: string;
  sort_order: number;
}

export interface RoundupItem {
  slug: string;
  title: string;
  category_slug: string;
  summary: string;
  offer_slugs: string[];
  methodology: string;
}

export interface GuideArticle {
  slug: string;
  title: string;
  author: string;
  summary: string;
  short_answer?: string;
  content: string;
  published_at: string;
}

export interface FaqItem {
  question: string;
  answer: string;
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

function toStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  return [];
}

function toSpecArray(raw: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => {
      if (!x || typeof x !== 'object') return null;
      const r = x as Record<string, unknown>;
      const label = String(r.label || '').trim();
      const value = String(r.value || '').trim();
      return label && value ? { label, value } : null;
    })
    .filter((x): x is { label: string; value: string } => Boolean(x));
}

function mapOfferRow(r: Record<string, unknown>): OfferItem {
  return {
    slug: String(r.slug || r.id || ''),
    title: String(r.title || ''),
    brand: String(r.brand || ''),
    badge_label: String(r.badge_label || '').trim() || undefined,
    rating: Number(r.rating) || 4.5,
    price_text: String(r.price_text || '$0'),
    merchant_name: String(r.merchant_name || 'Official Store'),
    coupon_code: String(r.coupon_code || '').trim() || undefined,
    cta_text: String(r.cta_text || '').trim() || undefined,
    affiliate_url: String(r.affiliate_url || 'https://example.com'),
    cover: resolveMediaUrl(r.cover) || undefined,
    pros: toStringArray(r.pros),
    cons: toStringArray(r.cons),
    specs: toSpecArray(r.specs_json || r.specs),
    verdict: String(r.verdict || ''),
    short_answer: String(r.short_answer || r.verdict || '').trim() || undefined,
    content: String(r.content || ''),
    sort_order: Number(r.sort_order) || 0,
  };
}

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const row = extractSeedRows(companySeed as unknown as SeedDocument, loc)[0] || {};
  const fallback: CompanyProfile = {
    name: String(row.company_name || row.name || 'BenchMark Pick'),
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

export async function loadOffers(locale: string): Promise<OfferItem[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(offerSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('products', 'offer');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 50 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows.map(mapOfferRow).sort((a, b) => a.sort_order - b.sort_order || b.rating - a.rating);
}

export async function loadOfferBySlug(locale: string, slug: string): Promise<OfferItem | null> {
  const items = await loadOffers(locale);
  return items.find((o) => o.slug === slug) ?? null;
}

export async function loadRoundups(locale: string): Promise<RoundupItem[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(roundupSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('products', 'roundup');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 30 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows.map((r) => ({
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    category_slug: String(r.category_slug || 'general'),
    summary: String(r.summary || ''),
    offer_slugs: toStringArray(r.offer_slugs),
    methodology: String(r.methodology || ''),
  }));
}

export async function loadRoundupBySlug(locale: string, slug: string): Promise<RoundupItem | null> {
  const items = await loadRoundups(locale);
  return items.find((r) => r.slug === slug) ?? null;
}

export async function loadArticles(locale: string): Promise<GuideArticle[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(articleSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'article');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 40 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows.map((r) => ({
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    author: String(r.author || 'Review Team'),
    summary: String(r.summary || ''),
    short_answer: String(r.short_answer || '').trim() || undefined,
    content: String(r.content || ''),
    published_at: String(r.published_at || '2026-04-01').slice(0, 10),
  }));
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<GuideArticle | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

export async function loadFaqs(locale: string): Promise<FaqItem[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(faqSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'faq');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 20 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows.map((r) => ({ question: String(r.question || ''), answer: String(r.answer || '') }));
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
