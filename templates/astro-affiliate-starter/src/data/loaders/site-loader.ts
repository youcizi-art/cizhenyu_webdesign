/**
 * 联盟营销 / 评测导购数据入口（单一路径）：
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

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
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

function mapRoundupRow(r: Record<string, unknown>): RoundupItem {
  return {
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    category_slug: String(r.category_slug || 'general'),
    summary: String(r.summary || ''),
    offer_slugs: toStringArray(r.offer_slugs),
    methodology: String(r.methodology || ''),
  };
}

function mapArticleRow(r: Record<string, unknown>): GuideArticle {
  return {
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    author: String(r.author || 'Review Team'),
    summary: String(r.summary || ''),
    short_answer: String(r.short_answer || '').trim() || undefined,
    content: String(r.content || ''),
    published_at: String(r.published_at || '2026-04-01').slice(0, 10),
  };
}

function mapFaqRow(r: Record<string, unknown>): FaqItem {
  return {
    question: String(r.question || ''),
    answer: String(r.answer || ''),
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
  const rows = await fetchList('products', 'offer', normalizeLocaleCode(locale));
  return rows.map(mapOfferRow).sort((a, b) => a.sort_order - b.sort_order || b.rating - a.rating);
}

export async function loadOfferBySlug(locale: string, slug: string): Promise<OfferItem | null> {
  const items = await loadOffers(locale);
  return items.find((o) => o.slug === slug) ?? null;
}

export async function loadRoundups(locale: string): Promise<RoundupItem[]> {
  const rows = await fetchList('products', 'roundup', normalizeLocaleCode(locale), 30);
  return rows.map(mapRoundupRow);
}

export async function loadRoundupBySlug(locale: string, slug: string): Promise<RoundupItem | null> {
  const items = await loadRoundups(locale);
  return items.find((r) => r.slug === slug) ?? null;
}

export async function loadArticles(locale: string): Promise<GuideArticle[]> {
  const rows = await fetchList('content', 'article', normalizeLocaleCode(locale), 40);
  return rows.map(mapArticleRow);
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<GuideArticle | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

export async function loadFaqs(locale: string): Promise<FaqItem[]> {
  const rows = await fetchList('content', 'faq', normalizeLocaleCode(locale), 20);
  return rows.map(mapFaqRow);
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
