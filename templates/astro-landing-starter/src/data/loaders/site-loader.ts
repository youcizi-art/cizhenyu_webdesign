/**
 * 单页落地页数据入口（单一路径）：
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

export interface TestimonialItem {
  slug: string;
  title: string;
  client_name: string;
  summary: string;
  metric?: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
    name: String(row.company_name || row.name || 'FlowPulse'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
}

function mapTestimonialRow(r: Record<string, unknown>): TestimonialItem {
  return {
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    client_name: String(r.client_name || 'Verified Customer'),
    summary: String(r.summary || ''),
    metric: String(r.metric || r.results || '').trim() || undefined,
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

export async function loadTestimonials(locale: string): Promise<TestimonialItem[]> {
  const rows = await fetchList('content', 'case_study', normalizeLocaleCode(locale), 12);
  return rows.map(mapTestimonialRow).filter((row) => row.slug);
}

export async function loadTestimonialBySlug(
  locale: string,
  slug: string,
): Promise<TestimonialItem | null> {
  const needle = String(slug || '').trim().toLowerCase();
  if (!needle) return null;
  const items = await loadTestimonials(locale);
  return items.find((item) => item.slug.toLowerCase() === needle) || null;
}

export async function loadFaqs(locale: string): Promise<FaqItem[]> {
  const rows = await fetchList('content', 'faq', normalizeLocaleCode(locale), 20);
  return rows.map(mapFaqRow);
}

/**
 * 落地页锚点导航：settings/nav_menu_item。
 * href 原样保留（可含 #anchors），不做 locale 前缀拼接。
 */
export async function loadAnchorNavItems(
  locale: string,
): Promise<Array<{ key: string; label: string; href: string }>> {
  const loc = normalizeLocaleCode(locale);
  const rows = await fetchList('settings', 'nav_menu_item', loc);
  return rows
    .map((row) => ({
      key: String(row.menu_key || row.href || row.label || '').trim() || 'nav',
      label: String(row.label || '').trim(),
      href: String(row.href || '#').trim() || '#',
      sort: Number(row.sort_order ?? 0),
    }))
    .filter((row) => row.label)
    .sort((a, b) => a.sort - b.sort)
    .map(({ key, label, href }) => ({ key, label, href }));
}

export async function submitSiteInquiry(payload: {
  locale: string;
  contact_name: string;
  email: string;
  company?: string;
  message: string;
  source?: string;
}): Promise<{ ok: boolean; msg: string; mode: 'mock' | 'cms' }> {
  const mode = getDataSourceMode();
  const res = await cmsSubmitForm('business', 'inquiry', {
    name: payload.contact_name,
    email: payload.email,
    subject: payload.company ? `Launch Lead - ${payload.company}` : 'Landing Page Lead',
    content: payload.message,
    source: payload.source || 'direct',
    locale: payload.locale,
  });
  return { ...res, mode };
}
