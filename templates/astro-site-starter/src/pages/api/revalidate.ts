import type { APIRoute } from 'astro';
import {
  normalizePurgePathInput,
  pathsForChromePurge,
  pathsForCollections,
} from '@/core/cache/revalidate-map';
import { getLastPurge, purgeHtmlPaths } from '@/core/cache/html-cache';
import { applyApiNoStoreHeaders } from '@/core/cache/http';
import { clearInflightCache } from '@/core/cms/client';
import {
  envSync,
  getSiteKey,
  getSiteOrigin,
  warmRuntimeEnv,
} from '@/core/cms/runtime-env';
import { getDefaultLocale, getSupportedLocales } from '@/core/i18n/locale';

/** pages 静态构建会把本路由烤成 GET JSON；POST 失效仅 workers 运行时有效 */
export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

type Body = {
  secret?: string;
  siteKey?: string;
  collections?: string[];
  paths?: string[];
  /** all | chrome；chrome=导航/页脚相关入口 */
  purge?: string;
};

function jsonWithNoStore(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  applyApiNoStoreHeaders(headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return Response.json(data, { ...init, headers });
}

export const POST: APIRoute = async ({ request, url }) => {
  await warmRuntimeEnv();
  const expectedSecret = envSync('REVALIDATE_SECRET');
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    return jsonWithNoStore({ ok: false, msg: '无效 JSON' }, { status: 400 });
  }

  const secret = String(body.secret || '').trim();
  if (!expectedSecret || secret !== expectedSecret) {
    return jsonWithNoStore({ ok: false, msg: 'unauthorized' }, { status: 401 });
  }

  const siteKey = String(body.siteKey || '').trim();
  if (siteKey && siteKey !== getSiteKey()) {
    return jsonWithNoStore({ ok: false, msg: 'siteKey mismatch' }, { status: 403 });
  }

  const locales = getSupportedLocales();
  const defaultLocale = getDefaultLocale();
  const collections = Array.isArray(body.collections) ? body.collections.map(String) : [];
  const explicitPaths = (Array.isArray(body.paths) ? body.paths.map(String) : [])
    .map((p) => normalizePurgePathInput(p))
    .filter((p): p is string => Boolean(p));
  const mapped = pathsForCollections(collections, locales, defaultLocale);
  const chromePaths =
    body.purge === 'chrome' ? pathsForChromePurge(locales, defaultLocale) : [];

  let paths: string[];
  if (body.purge === 'all') {
    paths = ['/*'];
  } else {
    paths = [...new Set([...mapped, ...chromePaths, ...explicitPaths])];
  }

  if (!paths.length) {
    return jsonWithNoStore(
      {
        ok: false,
        msg: '无有效失效路径：请传 collections、paths，或 purge=all|chrome',
      },
      { status: 400 }
    );
  }

  clearInflightCache();

  const siteOrigin = getSiteOrigin(url.origin);
  const purge = await purgeHtmlPaths({
    paths,
    locales,
    defaultLocale,
    siteOrigin,
  });

  const cdnOk = Boolean(purge.cloudflare?.ok);
  const cdnSkipped = Boolean(purge.cloudflare?.skipped);
  return jsonWithNoStore({
    ok: true,
    siteKey: getSiteKey(),
    paths: purge.paths,
    purged: {
      deleted: purge.deleted,
      mode: purge.mode,
      cloudflare: purge.cloudflare,
      at: purge.at,
    },
    msg: cdnOk
      ? 'revalidate purged (edge + local)'
      : cdnSkipped
        ? 'revalidate accepted（本地已清；CDN purge 跳过：缺 CF_ZONE_ID/CF_API_TOKEN）'
        : purge.deleted > 0
          ? 'revalidate purged local cache; CDN purge failed — see cloudflare.detail'
          : 'revalidate accepted (no matching local entries; CDN purge depends on CF credentials)',
  });
};

/** 观测最近一次 purge（验收用） */
export const GET: APIRoute = async () => {
  const last = getLastPurge();
  return jsonWithNoStore({ ok: true, lastPurge: last });
};
