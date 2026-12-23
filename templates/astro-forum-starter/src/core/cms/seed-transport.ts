/**
 * 本地 seed 数据源：响应形状与 CMS `/api/p` 公开接口同构。
 * 供 cmsFetchData / cmsSubmitForm 在 mock 模式下调用。
 */
import { getDefaultLocale, normalizeLocaleCode } from '@/core/i18n/locale';
import { getSeedDocument, type SeedDocument } from './seed-registry';

type PublicListPayload = {
  list: Array<Record<string, unknown>>;
  pages: { total: number; page: number; pageSize: number; totalPages: number };
  path?: string;
};

type PublicEnvelope<T> = {
  status: number;
  msg: string;
  data: T | null;
  error?: string;
};

function pickLocaleRow(
  localesMap: Record<string, Record<string, unknown>>,
  locale: string,
): Record<string, unknown> {
  const code = normalizeLocaleCode(locale);
  const def = getDefaultLocale();
  return localesMap[code] ?? localesMap[def] ?? Object.values(localesMap)[0] ?? {};
}

function flattenRows(doc: SeedDocument, locale: string): Array<Record<string, unknown>> {
  return (doc.items || []).map((item, index) => ({
    id: item.languageGroupKey || `seed-${index}`,
    languageGroupKey: item.languageGroupKey,
    locale: normalizeLocaleCode(locale),
    ...pickLocaleRow(item.locales || {}, locale),
  }));
}

/**
 * 从 resourcePath 解析集合 slug。
 * 例：`data/acme/settings/acme_company_info/single` → { slug: acme_company_info, single: true }
 * 例：`data/acme/content/acme_article` → { slug: acme_article, single: false }
 */
function parseDataResourcePath(resourcePath: string): {
  slug: string;
  single: boolean;
} | null {
  const clean = resourcePath.replace(/^\/+/, '').replace(/^data\//, '');
  const parts = clean.split('/').filter(Boolean);
  if (!parts.length) return null;
  let single = false;
  if (parts[parts.length - 1] === 'single') {
    single = true;
    parts.pop();
  }
  const slug = parts[parts.length - 1] || '';
  if (!slug) return null;
  return { slug, single };
}

function emptyList(path?: string): PublicListPayload {
  return {
    list: [],
    pages: { total: 0, page: 1, pageSize: 20, totalPages: 0 },
    path,
  };
}

function paginate(
  rows: Array<Record<string, unknown>>,
  page: number,
  pageSize: number,
  path?: string,
): PublicListPayload {
  const p = Math.max(1, page || 1);
  const size = Math.max(1, Math.min(200, pageSize || 20));
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / size) || 1);
  const start = (p - 1) * size;
  return {
    list: rows.slice(start, start + size),
    pages: { total, page: p, pageSize: size, totalPages },
    path,
  };
}

/** 处理 GET data/*，返回 envelope.data（与 cmsFetchData 解包后一致） */
export async function seedFetchData<T>(
  resourcePath: string,
  query?: Record<string, string | number | undefined>,
): Promise<T> {
  const parsed = parseDataResourcePath(resourcePath);
  if (!parsed) {
    throw new Error(`Local seed: cannot parse path ${resourcePath}`);
  }
  const doc = getSeedDocument(parsed.slug);
  if (!doc) {
    if (parsed.single) {
      throw new Error(`Local seed: collection not registered: ${parsed.slug}`);
    }
    return emptyList(resourcePath) as T;
  }

  const locale = String(query?.locale || getDefaultLocale());
  const rows = flattenRows(doc, locale);
  const published = rows.filter((row) => {
    const status = String(row.status || 'published').toLowerCase();
    return status === 'published' || status === '';
  });

  if (parsed.single) {
    const row = published[0] || rows[0];
    if (!row) throw new Error(`Local seed: no data for ${parsed.slug}`);
    return row as T;
  }

  const page = Number(query?.page ?? 1);
  const pageSize = Number(query?.pageSize ?? 50);
  return paginate(published.length ? published : rows, page, pageSize, resourcePath) as T;
}

/** 本地提交：校验通过即成功（不写盘；线上由 CMS 承接） */
export async function seedSubmitForm(
  _groupSubPath: string,
  _logical: string,
  _payload: Record<string, unknown>,
): Promise<{ ok: boolean; msg: string }> {
  return { ok: true, msg: 'Local seed mode: submission validated.' };
}

/** 供可选 HTTP `/api/p/*` 路由复用 */
export async function seedHandlePublicRequest(
  method: string,
  resourcePath: string,
  query: Record<string, string | number | undefined>,
  body?: Record<string, unknown>,
): Promise<PublicEnvelope<unknown>> {
  try {
    if (method.toUpperCase() === 'POST' && resourcePath.startsWith('submit/')) {
      const rest = resourcePath.replace(/^submit\//, '');
      const parts = rest.split('/').filter(Boolean);
      const slug = parts[parts.length - 1] || '';
      const group = parts.slice(0, -1).join('/') || 'business';
      const res = await seedSubmitForm(group, slug, body || {});
      return { status: res.ok ? 0 : 400, msg: res.msg, data: res.ok ? {} : null };
    }
    const data = await seedFetchData(resourcePath.replace(/^\//, ''), query);
    return { status: 0, msg: 'ok', data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 500, msg, data: null, error: msg };
  }
}
