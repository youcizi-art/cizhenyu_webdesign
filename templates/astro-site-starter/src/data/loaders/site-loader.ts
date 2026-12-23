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

export interface SeoFields {
  seo_title?: string;
  seo_description?: string;
  canonical_url?: string;
  robots_directive?: string;
  og_image?: string;
  schema_type?: string;
  schema_mapping?: unknown;
  short_answer?: string;
}

export interface CompanyProfile extends SeoFields {
  /** 展示名；CMS 字段为 company_name */
  name: string;
  company_name?: string;
  slogan: string;
  summary: string;
  short_answer: string;
  email: string;
  phone: string;
  address: string;
  country?: string;
  website?: string;
  founding_date?: string;
  social_profiles?: unknown;
  logo?: string;
  footer_logo?: string;
  about_content?: string;
  highlights?: Array<{ metric: string; label: string }>;
}

export interface ProductItem extends SeoFields {
  slug: string;
  title: string;
  sku?: string;
  brand?: string;
  tagline?: string;
  category_label?: string;
  summary: string;
  short_answer?: string;
  cover?: string;
  content?: string;
  spec_data?: Array<{ label: string; value: string }>;
  languageGroupKey?: string;
  updated_at?: string;
  publishedAt?: string;
}

export interface ArticleItem extends SeoFields {
  slug: string;
  title: string;
  author?: string;
  content_type?: string;
  summary: string;
  excerpt?: string;
  short_answer?: string;
  cover?: string;
  content?: string;
  languageGroupKey?: string;
  updated_at?: string;
  publishedAt?: string;
}

export interface FaqItem {
  question: string;
  answer: string;
  short_answer?: string;
}

export interface ContentBlockItem {
  block_key: string;
  title: string;
  subtitle: string;
  cta_label?: string;
  cta_url?: string;
  extra_json?: Record<string, unknown>;
}

export interface CaseStudyItem extends SeoFields {
  slug: string;
  title: string;
  client_name?: string;
  industry_label?: string;
  summary: string;
  cover?: string;
  metrics?: Array<{ label: string; value: string }>;
  challenge?: string;
  solution?: string;
  result?: string;
  content?: string;
}

export interface IndustryItem extends SeoFields {
  slug: string;
  title: string;
  summary: string;
  cover?: string;
  pain_points?: string;
  solution?: string;
  content?: string;
}

export interface ResourceItem {
  slug: string;
  title: string;
  category_label?: string;
  file_type?: string;
  summary: string;
  file_url?: string;
}

export interface PageItem extends SeoFields {
  slug: string;
  title: string;
  summary: string;
  content?: string;
  languageGroupKey?: string;
  updated_at?: string;
  publishedAt?: string;
}

function parseSpecArray(raw: unknown): Array<{ label: string; value: string }> {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const row = item as Record<string, unknown>;
        const label = String(row.label ?? row.key ?? row.name ?? '').trim();
        const value = String(row.value ?? '').trim();
        return label && value ? { label, value } : null;
      })
      .filter((x): x is { label: string; value: string } => Boolean(x));
  }
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      return parseSpecArray(JSON.parse(raw));
    } catch {
      return [];
    }
  }
  return [];
}

function firstImageUrl(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return resolveMediaUrl(raw);
  if (Array.isArray(raw) && raw.length) {
    const first = raw[0];
    if (typeof first === 'string') return resolveMediaUrl(first);
    if (first && typeof first === 'object') {
      const row = first as Record<string, unknown>;
      return resolveMediaUrl(row.url || row.src || row.image || first);
    }
  }
  if (typeof raw === 'object') {
    const row = raw as Record<string, unknown>;
    return resolveMediaUrl(row.url || row.src);
  }
  return '';
}

function mapSeoFields(row: Record<string, unknown>): SeoFields {
  return {
    seo_title: String(row.seo_title || '').trim() || undefined,
    seo_description: String(row.seo_description || '').trim() || undefined,
    canonical_url: String(row.canonical_url || '').trim() || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    schema_type: String(row.schema_type || '').trim() || undefined,
    schema_mapping: row.schema_mapping ?? undefined,
    short_answer: String(row.short_answer || '').trim() || undefined,
  };
}

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  const companyName = String(row.company_name || row.name || 'Site');
  return {
    name: companyName,
    company_name: companyName,
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    address: String(row.address || ''),
    country: String(row.country || '').trim() || undefined,
    website: String(row.website || '').trim() || undefined,
    founding_date: String(row.founding_date || '').trim() || undefined,
    social_profiles: row.social_profiles,
    logo: resolveMediaUrl(row.logo) || undefined,
    footer_logo: resolveMediaUrl(row.footer_logo) || undefined,
    about_content: String(row.about_content || '').trim() || undefined,
    highlights: Array.isArray(row.highlights)
      ? (row.highlights as Array<{ metric: string; label: string }>)
      : undefined,
    ...mapSeoFields(row),
  };
}

function mapProductRow(row: Record<string, unknown>): ProductItem {
  const cover = resolveMediaUrl(row.cover) || firstImageUrl(row.images) || '';
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    sku: String(row.sku || ''),
    brand: String(row.brand || '').trim() || undefined,
    tagline: String(row.tagline || '').trim() || undefined,
    category_label: String(row.category_label || ''),
    summary: String(row.summary || row.tagline || ''),
    short_answer: String(row.short_answer || ''),
    cover: cover || undefined,
    content: String(row.description || row.content || ''),
    spec_data: parseSpecArray(row.spec_data),
    languageGroupKey: String(row.languageGroupKey || row.language_group_key || row.slug || '').trim(),
    updated_at: String(row.updated_at || row.updatedAt || '').trim() || undefined,
    publishedAt: String(row.publishedAt || row.published_at || '').trim() || undefined,
    ...mapSeoFields(row),
  };
}

function mapArticleRow(row: Record<string, unknown>): ArticleItem {
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    author: String(row.author || ''),
    content_type: String(row.content_type || '').trim() || undefined,
    summary: String(row.summary || row.excerpt || ''),
    excerpt: String(row.excerpt || '').trim() || undefined,
    short_answer: String(row.short_answer || ''),
    cover: resolveMediaUrl(row.cover),
    content: String(row.content || ''),
    languageGroupKey: String(row.languageGroupKey || row.language_group_key || row.slug || '').trim(),
    updated_at: String(row.updated_at || row.updatedAt || '').trim() || undefined,
    publishedAt: String(row.publishedAt || row.published_at || '').trim() || undefined,
    ...mapSeoFields(row),
  };
}

function mapFaqRow(row: Record<string, unknown>): FaqItem {
  return {
    question: String(row.question || row.title || ''),
    answer: String(row.answer || row.content || ''),
    short_answer: String(row.short_answer || '').trim() || undefined,
  };
}

function mapCaseStudyRow(row: Record<string, unknown>): CaseStudyItem {
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    client_name: String(row.client_name || row.client || '').trim() || undefined,
    industry_label: String(row.industry_label || row.industry || '').trim() || undefined,
    summary: String(row.summary || row.excerpt || ''),
    cover: resolveMediaUrl(row.cover) || undefined,
    metrics: parseSpecArray(row.metrics),
    challenge: String(row.challenge || '').trim() || undefined,
    solution: String(row.solution || '').trim() || undefined,
    result: String(row.result || row.outcome || '').trim() || undefined,
    content: String(row.content || '').trim() || undefined,
    ...mapSeoFields(row),
  };
}

function mapIndustryRow(row: Record<string, unknown>): IndustryItem {
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || row.name || ''),
    summary: String(row.summary || row.description || ''),
    cover: resolveMediaUrl(row.cover) || undefined,
    pain_points: String(row.pain_points || '').trim() || undefined,
    solution: String(row.solution || '').trim() || undefined,
    content: String(row.content || '').trim() || undefined,
    ...mapSeoFields(row),
  };
}

function firstMediaUrl(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (!raw) return '';
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const url = firstMediaUrl(item);
      if (url) return url;
    }
    return '';
  }
  if (typeof raw === 'object') {
    const row = raw as Record<string, unknown>;
    for (const key of ['url', 'src', 'href', 'path', 'key']) {
      const v = row[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
  }
  return '';
}

function mapResourceRow(row: Record<string, unknown>): ResourceItem {
  const fromFiles = firstMediaUrl(row.download_file ?? row.file);
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    category_label: String(row.category_label || row.category || row.resource_type || '').trim() || undefined,
    file_type: String(row.file_format || row.file_type || '').trim() || undefined,
    summary: String(row.summary || row.description || ''),
    file_url: String(row.file_url || row.download_url || fromFiles || '').trim() || undefined,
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

export async function loadProducts(locale: string): Promise<ProductItem[]> {
  const rows = await fetchList('products', 'product', normalizeLocaleCode(locale));
  return rows.map(mapProductRow);
}

export async function loadProductBySlug(locale: string, slug: string): Promise<ProductItem | null> {
  const items = await loadProducts(locale);
  return items.find((p) => p.slug === slug) ?? null;
}

export async function loadArticles(locale: string): Promise<ArticleItem[]> {
  const rows = await fetchList('content', 'article', normalizeLocaleCode(locale));
  return rows.map(mapArticleRow);
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<ArticleItem | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

export async function loadFaqs(locale: string): Promise<FaqItem[]> {
  const rows = await fetchList('content', 'faq', normalizeLocaleCode(locale));
  return rows.map(mapFaqRow);
}

export async function loadCaseStudies(locale: string): Promise<CaseStudyItem[]> {
  const rows = await fetchList('content', 'case_study', normalizeLocaleCode(locale));
  return rows.map(mapCaseStudyRow);
}

export async function loadCaseStudyBySlug(locale: string, slug: string): Promise<CaseStudyItem | null> {
  const items = await loadCaseStudies(locale);
  return items.find((c) => c.slug === slug) ?? null;
}

export async function loadIndustries(locale: string): Promise<IndustryItem[]> {
  const rows = await fetchList('content', 'industry', normalizeLocaleCode(locale));
  return rows.map(mapIndustryRow);
}

export async function loadIndustryBySlug(locale: string, slug: string): Promise<IndustryItem | null> {
  const items = await loadIndustries(locale);
  return items.find((i) => i.slug === slug) ?? null;
}

export async function loadResources(locale: string): Promise<ResourceItem[]> {
  const rows = await fetchList('content', 'resource', normalizeLocaleCode(locale));
  return rows.map(mapResourceRow);
}

function mapPageRow(row: Record<string, unknown>): PageItem {
  return {
    slug: String(row.slug || row.url_slug || row.id || ''),
    title: String(row.title || ''),
    summary: String(row.summary || row.excerpt || ''),
    content: String(row.content || '').trim() || undefined,
    languageGroupKey: String(row.languageGroupKey || row.language_group_key || row.slug || '').trim(),
    updated_at: String(row.updated_at || row.updatedAt || '').trim() || undefined,
    publishedAt: String(row.publishedAt || row.published_at || '').trim() || undefined,
    ...mapSeoFields(row),
  };
}

export async function loadPages(locale: string): Promise<PageItem[]> {
  const rows = await fetchList('content', 'page', normalizeLocaleCode(locale));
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

export async function submitSiteInquiry(payload: {
  locale: string;
  contact_name: string;
  email: string;
  company?: string;
  country?: string;
  product_interest?: string;
  message: string;
}): Promise<{ ok: boolean; msg: string; mode: 'mock' | 'cms' }> {
  const mode = getDataSourceMode();
  const res = await cmsSubmitForm('business', 'inquiry', payload);
  return { ...res, mode };
}
