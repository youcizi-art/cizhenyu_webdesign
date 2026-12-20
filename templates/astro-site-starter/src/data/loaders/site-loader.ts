/**
 * 双模数据加载器（页面唯一调用的数据入口）：
 * - dataSource = "mock" 时直接读取根目录 `seed/*.json`（与 Deploy `seed_inject` 完全同构，静态定稿后零转换一键灌入 CMS）
 * - dataSource = "cms" 时自动请求 cizhenyu_payload 公开接口 `/api/p/*`
 */
import companySeed from '@seed/company_info.json';
import contentBlockSeed from '@seed/content_block.json';
import productSeed from '@seed/product.json';
import articleSeed from '@seed/article.json';
import faqSeed from '@seed/faq.json';
import caseStudySeed from '@seed/case_study.json';
import industrySeed from '@seed/industry.json';
import resourceSeed from '@seed/resource.json';
import navMenuItemSeed from '@seed/nav_menu_item.json';
import {
  cmsFetchData,
  cmsSubmitForm,
  collectionFullPath,
  normalizeEntityRow,
  resolveMediaUrl,
  type PublicListPayload,
} from '@/core/cms/client';
import { envSync, getDataSourceMode, getSiteConfig } from '@/core/cms/runtime-env';
import { getDefaultLocale, normalizeLocaleCode } from '@/core/i18n/locale';

interface SeedEntry {
  languageGroupKey: string;
  locales: Record<string, Record<string, unknown>>;
}

interface SeedDocument {
  collectionSlug: string;
  items: SeedEntry[];
}

export interface SeoFields {
  seo_title?: string;
  seo_description?: string;
  canonical_url?: string;
  robots_directive?: string;
  og_image?: string;
  schema_type?: string;
  schema_mapping?: unknown;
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
  /** 兼容 seed；CMS 分类走 taxonomy_ids */
  category_label?: string;
  summary: string;
  short_answer?: string;
  cover?: string;
  /** CMS 字段 description；seed 可用 content */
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

function pickSeedLocaleRow(
  localesMap: Record<string, Record<string, unknown>>,
  locale: string
): Record<string, unknown> {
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
  };
}

function mapCompanyRow(
  row: Record<string, unknown>,
  fallback?: Partial<CompanyProfile>
): CompanyProfile {
  const companyName = String(row.company_name || row.name || fallback?.name || 'Site');
  return {
    name: companyName,
    company_name: companyName,
    slogan: String(row.slogan || fallback?.slogan || ''),
    summary: String(row.summary || fallback?.summary || ''),
    short_answer: String(row.short_answer || row.summary || fallback?.short_answer || ''),
    email: String(row.email || fallback?.email || ''),
    phone: String(row.phone || fallback?.phone || ''),
    address: String(row.address || fallback?.address || ''),
    country: String(row.country || fallback?.country || '').trim() || undefined,
    website: String(row.website || fallback?.website || '').trim() || undefined,
    founding_date: String(row.founding_date || fallback?.founding_date || '').trim() || undefined,
    social_profiles: row.social_profiles ?? fallback?.social_profiles,
    logo: resolveMediaUrl(row.logo) || fallback?.logo,
    footer_logo: resolveMediaUrl(row.footer_logo) || fallback?.footer_logo,
    about_content: String(row.about_content || fallback?.about_content || '').trim() || undefined,
    highlights: Array.isArray(row.highlights)
      ? (row.highlights as Array<{ metric: string; label: string }>)
      : fallback?.highlights,
    ...mapSeoFields(row),
  };
}

function mapProductRow(row: Record<string, unknown>): ProductItem {
  const cover =
    resolveMediaUrl(row.cover) ||
    firstImageUrl(row.images) ||
    '';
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

/**
 * CMS 模式优先公开 API。
 * - 开发环境或显式 PUBLIC_CMS_SEED_FALLBACK=1：失败回退 seed（便于本地）
 * - 生产 CMS 对接：失败上抛，避免用 seed 冒充线上 CMS 内容
 */
async function withCmsFallback<T>(label: string, cmsFn: () => Promise<T>, seedFn: () => T): Promise<T> {
  if (getDataSourceMode() === 'mock') return seedFn();
  try {
    return await cmsFn();
  } catch (err) {
    const allowFallback =
      Boolean(import.meta.env.DEV) || envSync('PUBLIC_CMS_SEED_FALLBACK') === '1';
    const msg = err instanceof Error ? err.message : String(err);
    if (allowFallback) {
      console.warn(`[site-loader] ${label} CMS 失败，回退 seed: ${msg}`);
      return seedFn();
    }
    throw err;
  }
}

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const seedRows = extractSeedRows(companySeed as unknown as SeedDocument, loc);
  const mockFallback = mapCompanyRow(seedRows[0] || {});
  return withCmsFallback(
    'company_info',
    async () => {
      const path = collectionFullPath('settings', 'company_info');
      const raw = await cmsFetchData<Record<string, unknown>>(`data/${path}/single`, { locale: loc });
      return mapCompanyRow(normalizeEntityRow<Record<string, unknown>>(raw), mockFallback);
    },
    () => mockFallback,
  );
}

export async function loadContentBlocks(locale: string): Promise<Record<string, ContentBlockItem>> {
  const loc = normalizeLocaleCode(locale);
  const toMap = (rows: Array<Record<string, unknown>>) => {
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
  };
  return withCmsFallback(
    'content_block',
    async () => {
      const path = collectionFullPath('content', 'content_block');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 30,
      });
      return toMap((payload.list || []).map((item) => normalizeEntityRow(item)));
    },
    () => toMap(extractSeedRows(contentBlockSeed as unknown as SeedDocument, loc)),
  );
}

export async function loadProducts(locale: string): Promise<ProductItem[]> {
  const loc = normalizeLocaleCode(locale);
  return withCmsFallback(
    'product',
    async () => {
      const path = collectionFullPath('products', 'product');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      return (payload.list || []).map((item) => mapProductRow(normalizeEntityRow(item)));
    },
    () => extractSeedRows(productSeed as unknown as SeedDocument, loc).map(mapProductRow),
  );
}

export async function loadProductBySlug(locale: string, slug: string): Promise<ProductItem | null> {
  const items = await loadProducts(locale);
  return items.find((p) => p.slug === slug) ?? null;
}

export async function loadArticles(locale: string): Promise<ArticleItem[]> {
  const loc = normalizeLocaleCode(locale);
  return withCmsFallback(
    'article',
    async () => {
      const path = collectionFullPath('content', 'article');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      return (payload.list || []).map((item) => mapArticleRow(normalizeEntityRow(item)));
    },
    () => extractSeedRows(articleSeed as unknown as SeedDocument, loc).map(mapArticleRow),
  );
}

export async function loadArticleBySlug(locale: string, slug: string): Promise<ArticleItem | null> {
  const items = await loadArticles(locale);
  return items.find((a) => a.slug === slug) ?? null;
}

function mapFaqRow(row: Record<string, unknown>): FaqItem {
  return {
    question: String(row.question || row.title || ''),
    answer: String(row.answer || row.content || ''),
    short_answer: String(row.short_answer || '').trim() || undefined,
  };
}

export async function loadFaqs(locale: string): Promise<FaqItem[]> {
  const loc = normalizeLocaleCode(locale);
  return withCmsFallback(
    'faq',
    async () => {
      const path = collectionFullPath('content', 'faq');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      return (payload.list || []).map((item) => mapFaqRow(normalizeEntityRow(item)));
    },
    () => extractSeedRows(faqSeed as unknown as SeedDocument, loc).map(mapFaqRow),
  );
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

export async function loadCaseStudies(locale: string): Promise<CaseStudyItem[]> {
  const loc = normalizeLocaleCode(locale);
  return withCmsFallback(
    'case_study',
    async () => {
      const path = collectionFullPath('content', 'case_study');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      return (payload.list || []).map((item) => mapCaseStudyRow(normalizeEntityRow(item)));
    },
    () => extractSeedRows(caseStudySeed as unknown as SeedDocument, loc).map(mapCaseStudyRow),
  );
}

export async function loadCaseStudyBySlug(locale: string, slug: string): Promise<CaseStudyItem | null> {
  const items = await loadCaseStudies(locale);
  return items.find((c) => c.slug === slug) ?? null;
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

export async function loadIndustries(locale: string): Promise<IndustryItem[]> {
  const loc = normalizeLocaleCode(locale);
  return withCmsFallback(
    'industry',
    async () => {
      const path = collectionFullPath('content', 'industry');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      return (payload.list || []).map((item) => mapIndustryRow(normalizeEntityRow(item)));
    },
    () => extractSeedRows(industrySeed as unknown as SeedDocument, loc).map(mapIndustryRow),
  );
}

export async function loadIndustryBySlug(locale: string, slug: string): Promise<IndustryItem | null> {
  const items = await loadIndustries(locale);
  return items.find((i) => i.slug === slug) ?? null;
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

export async function loadResources(locale: string): Promise<ResourceItem[]> {
  const loc = normalizeLocaleCode(locale);
  return withCmsFallback(
    'resource',
    async () => {
      const path = collectionFullPath('content', 'resource');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      return (payload.list || []).map((item) => mapResourceRow(normalizeEntityRow(item)));
    },
    () => extractSeedRows(resourceSeed as unknown as SeedDocument, loc).map(mapResourceRow),
  );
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
 * CMS 模式优先公开导航集合，失败回退 seed/config。
 */
export function loadNavItems(locale: string): Array<{ key: string; label: string; href: string }> {
  if (getDataSourceMode() === 'mock') {
    const fromSeed = navItemsFromSeed(locale);
    return fromSeed.length ? fromSeed : navItemsFromConfig(locale);
  }
  // CMS 同步模式下仍同步可读 seed/config，页面端异步拉取见 loadNavItemsAsync
  const fromSeed = navItemsFromSeed(locale);
  return fromSeed.length ? fromSeed : navItemsFromConfig(locale);
}

export async function loadNavItemsAsync(
  locale: string,
): Promise<Array<{ key: string; label: string; href: string }>> {
  const loc = normalizeLocaleCode(locale);
  if (getDataSourceMode() === 'cms') {
    try {
      const path = collectionFullPath('settings', 'nav_menu_item');
      const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, {
        locale: loc,
        page: 1,
        pageSize: 50,
      });
      const rows = (payload.list || [])
        .map((item) => normalizeEntityRow(item))
        .map((row) => ({
          key: String(row.menu_key || row.href || row.label || '').trim() || 'nav',
          label: String(row.label || '').trim(),
          hrefRaw: String(row.href || '/').trim() || '/',
          sort: Number(row.sort_order ?? 0),
        }))
        .filter((row) => row.label)
        .sort((a, b) => a.sort - b.sort);
      if (rows.length) {
        return rows.map((row) => {
          const sub =
            row.hrefRaw === '/' ? '' : row.hrefRaw.startsWith('/') ? row.hrefRaw : `/${row.hrefRaw}`;
          return { key: row.key, label: row.label, href: `/${loc}${sub}` };
        });
      }
    } catch {
      // fall through
    }
  }
  return loadNavItems(locale);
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
  if (mode === 'mock') {
    return {
      ok: true,
      mode: 'mock',
      msg: 'Static preview mode: inquiry validated locally.',
    };
  }
  const res = await cmsSubmitForm('business', 'inquiry', payload);
  return { ...res, mode: 'cms' };
}
