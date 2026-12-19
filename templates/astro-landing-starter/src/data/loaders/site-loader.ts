/**
 * 单页落地页双模数据加载器（Mock seed/*.json 与 CMS /api/p/* 同构）。
 */
import companySeed from '@seed/company_info.json';
import blockSeed from '@seed/content_block.json';
import caseSeed from '@seed/case_study.json';
import faqSeed from '@seed/faq.json';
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
    name: String(row.company_name || row.name || 'FlowPulse'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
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
    logo: resolveMediaUrl(cmsRow.logo) || fallback.logo,
    og_image: resolveMediaUrl(cmsRow.og_image) || fallback.og_image,
    robots_directive: String(cmsRow.robots_directive || '').trim() || fallback.robots_directive,
  };
}

export async function loadContentBlocks(locale: string): Promise<Record<string, ContentBlockItem>> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(blockSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'content_block');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 30 });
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
        r.extra_json && typeof r.extra_json === 'object' ? (r.extra_json as Record<string, unknown>) : undefined,
    };
  }
  return map;
}

export async function loadTestimonials(locale: string): Promise<TestimonialItem[]> {
  const loc = normalizeLocaleCode(locale);
  let rows: Array<Record<string, unknown>> = [];
  if (getDataSourceMode() === 'mock') {
    rows = extractSeedRows(caseSeed as unknown as SeedDocument, loc);
  } else {
    const path = collectionFullPath('content', 'case_study');
    const payload = await cmsFetchData<PublicListPayload>(`data/${path}`, { locale: loc, page: 1, pageSize: 12 });
    rows = (payload.list || []).map((item) => normalizeEntityRow(item));
  }
  return rows.map((r) => ({
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    client_name: String(r.client_name || 'Verified Customer'),
    summary: String(r.summary || ''),
    metric: String(r.metric || r.results || '').trim() || undefined,
  }));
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
  return rows.map((r) => ({
    question: String(r.question || ''),
    answer: String(r.answer || ''),
  }));
}

function anchorNavFromConfig(locale: string): Array<{ key: string; label: string; href: string }> {
  const cfg = getSiteConfig();
  const loc = normalizeLocaleCode(locale);
  return (cfg.navigation || []).map((item) => {
    const labels = item.labels as Record<string, string>;
    return {
      key: item.key,
      label: labels[loc] || labels['en-US'] || Object.values(labels)[0] || item.key,
      href: item.href,
    };
  });
}

function loadAnchorNavFromSeed(locale: string): Array<{ key: string; label: string; href: string }> {
  const loc = normalizeLocaleCode(locale);
  const rows = extractSeedRows(navMenuItemSeed as unknown as SeedDocument, loc)
    .map((row) => ({
      key: String(row.menu_key || row.href || row.label || '').trim() || 'nav',
      label: String(row.label || '').trim(),
      href: String(row.href || '#').trim() || '#',
      sort: Number(row.sort_order ?? 0),
    }))
    .filter((row) => row.label)
    .sort((a, b) => a.sort - b.sort);
  return rows.map(({ key, label, href }) => ({ key, label, href }));
}

/** 落地页锚点导航：优先 seed/nav_menu_item（保留 #hash），空则回退 config。 */
export function loadAnchorNavItems(locale: string): Array<{ key: string; label: string; href: string }> {
  const fromSeed = loadAnchorNavFromSeed(locale);
  if (fromSeed.length) return fromSeed;
  return anchorNavFromConfig(locale);
}

export async function submitSiteInquiry(payload: {
  locale: string;
  contact_name: string;
  email: string;
  company?: string;
  message: string;
  source?: string;
}): Promise<{ ok: boolean; msg: string; mode: 'mock' | 'cms' }> {
  if (getDataSourceMode() === 'mock') {
    return {
      ok: true,
      mode: 'mock',
      msg: 'Static preview mode: lead captured locally with UTM attribution.',
    };
  }
  const res = await cmsSubmitForm('business', 'inquiry', {
    name: payload.contact_name,
    email: payload.email,
    subject: payload.company ? `Launch Lead - ${payload.company}` : 'Landing Page Lead',
    content: payload.message,
    source: payload.source || 'direct',
    locale: payload.locale,
  });
  return { ...res, mode: 'cms' };
}
