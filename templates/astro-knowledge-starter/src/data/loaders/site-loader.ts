import companySeed from '@seed/company_info.json';
import docSeed from '@seed/doc_page.json';
import questionSeed from '@seed/question.json';
import answerSeed from '@seed/answer.json';
import entitySeed from '@seed/entity.json';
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

interface SeedDocument {
  collectionSlug: string;
  items: Array<{ languageGroupKey: string; locales: Record<string, Record<string, unknown>> }>;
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

export interface DocPageItem {
  slug: string;
  title: string;
  space_slug: string;
  parent_slug?: string;
  summary: string;
  short_answer?: string;
  content: string;
  version_label?: string;
  sort_order: number;
}

export interface QuestionItem {
  slug: string;
  title: string;
  topic: string;
  author_name: string;
  content: string;
  solved: boolean;
  short_answer?: string;
}

export interface AnswerItem {
  id: string;
  question_slug: string;
  author_name: string;
  content: string;
  is_accepted: boolean;
  upvotes: number;
}

export interface GlossaryEntity {
  slug: string;
  entity_name: string;
  summary: string;
}

function extractSeedRows(doc: SeedDocument, locale: string): Array<Record<string, unknown>> {
  const code = normalizeLocaleCode(locale);
  const def = getDefaultLocale();
  return (doc.items || []).map((item) => ({
    languageGroupKey: item.languageGroupKey,
    ...(item.locales?.[code] ?? item.locales?.[def] ?? Object.values(item.locales || {})[0] ?? {}),
  }));
}

export async function loadCompanyProfile(locale: string): Promise<CompanyProfile> {
  const loc = normalizeLocaleCode(locale);
  const row = extractSeedRows(companySeed as unknown as SeedDocument, loc)[0] || {};
  const fallback: CompanyProfile = {
    name: String(row.company_name || row.name || 'ClearDocs Knowledge Hub'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
  if (getDataSourceMode() === 'mock') return fallback;
  const raw = await cmsFetchData<Record<string, unknown>>(`data/${collectionFullPath('settings', 'company_info')}/single`, { locale: loc });
  const cmsRow = normalizeEntityRow<Record<string, unknown>>(raw);
  return { ...fallback, name: String(cmsRow.company_name || fallback.name), summary: String(cmsRow.summary || fallback.summary) };
}

export async function loadDocPages(locale: string): Promise<DocPageItem[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(docSeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('knowledge', 'doc_page')}`, { locale: loc, page: 1, pageSize: 100 })).list || []).map((x) => normalizeEntityRow(x));
  return rows
    .map((r) => ({
      slug: String(r.slug || ''),
      title: String(r.title || ''),
      space_slug: String(r.space_slug || 'Getting Started'),
      parent_slug: String(r.parent_slug || '').trim() || undefined,
      summary: String(r.summary || ''),
      short_answer: String(r.short_answer || '').trim() || undefined,
      content: String(r.content || ''),
      version_label: String(r.version_label || 'v2.0'),
      sort_order: Number(r.sort_order) || 0,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

export async function loadDocBySlug(locale: string, slug: string): Promise<DocPageItem | null> {
  return (await loadDocPages(locale)).find((d) => d.slug === slug) ?? null;
}

export async function loadQuestions(locale: string): Promise<QuestionItem[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(questionSeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('community', 'question')}`, { locale: loc, page: 1, pageSize: 60 })).list || []).map((x) => normalizeEntityRow(x));
  return rows.map((r) => ({
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    topic: String(r.topic || 'General'),
    author_name: String(r.author_name || 'Member'),
    content: String(r.content || ''),
    solved: Boolean(r.solved),
    short_answer: String(r.short_answer || '').trim() || undefined,
  }));
}

export async function loadQuestionBySlug(locale: string, slug: string): Promise<QuestionItem | null> {
  return (await loadQuestions(locale)).find((q) => q.slug === slug) ?? null;
}

export async function loadAnswersForQuestion(locale: string, questionSlug: string): Promise<AnswerItem[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(answerSeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('community', 'answer')}`, { locale: loc, page: 1, pageSize: 60 })).list || []).map((x) => normalizeEntityRow(x));
  return rows
    .filter((r) => String(r.question_slug || '') === questionSlug)
    .map((r, i) => ({
      id: String(r.id || i),
      question_slug: String(r.question_slug || ''),
      author_name: String(r.author_name || 'Contributor'),
      content: String(r.content || ''),
      is_accepted: Boolean(r.is_accepted),
      upvotes: Number(r.upvotes) || 0,
    }))
    .sort((a, b) => Number(b.is_accepted) - Number(a.is_accepted) || b.upvotes - a.upvotes);
}

export async function loadGlossary(locale: string): Promise<GlossaryEntity[]> {
  const loc = normalizeLocaleCode(locale);
  const rows =
    getDataSourceMode() === 'mock'
      ? extractSeedRows(entitySeed as unknown as SeedDocument, loc)
      : ((await cmsFetchData<PublicListPayload>(`data/${collectionFullPath('knowledge', 'entity')}`, { locale: loc, page: 1, pageSize: 100 })).list || []).map((x) => normalizeEntityRow(x));
  return rows.map((r) => ({
    slug: String(r.slug || ''),
    entity_name: String(r.entity_name || ''),
    summary: String(r.summary || ''),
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
