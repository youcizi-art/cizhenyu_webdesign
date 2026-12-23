/**
 * 站点数据入口（单一路径）：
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

function mapCompanyRow(row: Record<string, unknown>): CompanyProfile {
  return {
    name: String(row.company_name || row.name || 'ClearDocs Knowledge Hub'),
    slogan: String(row.slogan || ''),
    summary: String(row.summary || ''),
    short_answer: String(row.short_answer || row.summary || ''),
    email: String(row.email || ''),
    logo: resolveMediaUrl(row.logo) || undefined,
    og_image: resolveMediaUrl(row.og_image) || undefined,
    robots_directive: String(row.robots_directive || '').trim() || undefined,
  };
}

function mapDocPageRow(r: Record<string, unknown>): DocPageItem {
  return {
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    space_slug: String(r.space_slug || 'Getting Started'),
    parent_slug: String(r.parent_slug || '').trim() || undefined,
    summary: String(r.summary || ''),
    short_answer: String(r.short_answer || '').trim() || undefined,
    content: String(r.content || ''),
    version_label: String(r.version_label || 'v2.0'),
    sort_order: Number(r.sort_order) || 0,
  };
}

function mapQuestionRow(r: Record<string, unknown>): QuestionItem {
  return {
    slug: String(r.slug || ''),
    title: String(r.title || ''),
    topic: String(r.topic || 'General'),
    author_name: String(r.author_name || 'Member'),
    content: String(r.content || ''),
    solved: Boolean(r.solved),
    short_answer: String(r.short_answer || '').trim() || undefined,
  };
}

function mapAnswerRow(r: Record<string, unknown>, i: number): AnswerItem {
  return {
    id: String(r.id || i),
    question_slug: String(r.question_slug || ''),
    author_name: String(r.author_name || 'Contributor'),
    content: String(r.content || ''),
    is_accepted: Boolean(r.is_accepted),
    upvotes: Number(r.upvotes) || 0,
  };
}

function mapGlossaryRow(r: Record<string, unknown>): GlossaryEntity {
  return {
    slug: String(r.slug || ''),
    entity_name: String(r.entity_name || ''),
    summary: String(r.summary || ''),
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

export async function loadDocPages(locale: string): Promise<DocPageItem[]> {
  const rows = await fetchList('knowledge', 'doc_page', normalizeLocaleCode(locale), 100);
  return rows.map(mapDocPageRow).sort((a, b) => a.sort_order - b.sort_order);
}

export async function loadDocBySlug(locale: string, slug: string): Promise<DocPageItem | null> {
  return (await loadDocPages(locale)).find((d) => d.slug === slug) ?? null;
}

export async function loadQuestions(locale: string): Promise<QuestionItem[]> {
  const rows = await fetchList('community', 'question', normalizeLocaleCode(locale), 60);
  return rows.map(mapQuestionRow);
}

export async function loadQuestionBySlug(locale: string, slug: string): Promise<QuestionItem | null> {
  return (await loadQuestions(locale)).find((q) => q.slug === slug) ?? null;
}

export async function loadAnswersForQuestion(locale: string, questionSlug: string): Promise<AnswerItem[]> {
  const rows = await fetchList('community', 'answer', normalizeLocaleCode(locale), 60);
  return rows
    .filter((r) => String(r.question_slug || '') === questionSlug)
    .map((r, i) => mapAnswerRow(r, i))
    .sort((a, b) => Number(b.is_accepted) - Number(a.is_accepted) || b.upvotes - a.upvotes);
}

export async function loadGlossary(locale: string): Promise<GlossaryEntity[]> {
  const rows = await fetchList('knowledge', 'entity', normalizeLocaleCode(locale), 100);
  return rows.map(mapGlossaryRow);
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
