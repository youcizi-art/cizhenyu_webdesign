/**
 * HTML 页面缓存：
 * - 优先 Cloudflare `caches.default`（按站点真实 origin + 世代键）
 * - 本地 Node / astro dev 回退到进程内 Map
 * - 常态 TTL 默认 48h；内容新鲜度靠 CMS webhook / 部署后 revalidate
 * - Zone Purge 清不掉 Worker Cache API，必须在本模块 delete 或换世代
 */
import { envAsync, envSync } from '@/core/cms/runtime-env';
import {
  CHROME_EXTRA_PREFIXES,
  COLLECTION_PATH_PREFIXES,
  expandPurgePaths,
  normalizePathname,
} from './revalidate-map';
import {
  DEFAULT_HTML_CACHE_TTL_SECONDS,
  MIN_HTML_CACHE_TTL_SECONDS,
  resolveHtmlCacheTtlSeconds,
} from './ttl';

export type HtmlCacheEntry = {
  status: number;
  headers: Array<[string, string]>;
  body: string;
  expiresAt: number;
};

export type PurgeResult = {
  paths: string[];
  deleted: number;
  mode: 'memory' | 'cache-api' | 'cloudflare-api' | 'mixed';
  cloudflare?: { ok: boolean; skipped?: boolean; detail?: string };
  at: number;
};

const MEMORY = new Map<string, HtmlCacheEntry>();
let lastPurge: PurgeResult | null = null;
let memoryPurgeGeneration = 0;
const PURGE_GEN_REQ = 'https://html-cache.internal/meta/purge-generation';

function cacheKey(url: URL) {
  return `${url.pathname}${url.search}`;
}

async function cacheEpoch(): Promise<string> {
  try {
    const epoch = (await envAsync('HTML_CACHE_EPOCH')).trim();
    if (epoch) return epoch;
  } catch {
    // ignore
  }
  return envSync('HTML_CACHE_EPOCH') || '0';
}

async function cacheApiRequest(url: URL) {
  const path = `${url.pathname}${url.search}` || '/';
  const origin = url.origin && url.origin !== 'null' ? url.origin : 'https://html-cache.local';
  const epoch = await cacheEpoch();
  return new Request(new URL(`/.html-cache/${epoch}${path}`, origin).href, {
    method: 'GET',
  });
}

type CfCacheStorage = CacheStorage & { default?: Cache };

function getGlobalCaches(): CfCacheStorage | undefined {
  const g = globalThis as typeof globalThis & { caches?: CfCacheStorage };
  return g.caches;
}

export function getLastPurge() {
  return lastPurge;
}

/** 本地开发默认关闭 HTML 缓存；设 HTML_CACHE_IN_DEV=1 可强制开启 */
export function shouldUseHtmlCache() {
  const force = String(import.meta.env.HTML_CACHE_IN_DEV || envSync('HTML_CACHE_IN_DEV') || '').trim() === '1';
  if (import.meta.env.DEV && !force) return false;
  if (String(import.meta.env.DISABLE_HTML_CACHE || envSync('DISABLE_HTML_CACHE') || '').trim() === '1') {
    return false;
  }
  return true;
}

function readTtlSeconds(headers?: Headers | Array<[string, string]>) {
  const raw =
    headers instanceof Headers
      ? headers.get('cache-control') || headers.get('cdn-cache-control') || ''
      : (headers || []).find(([k]) => {
          const n = k.toLowerCase();
          return n === 'cache-control' || n === 'cdn-cache-control';
        })?.[1] || '';
  const match = /s-maxage=(\d+)/i.exec(raw) || /max-age=(\d+)/i.exec(raw);
  const ttl = match ? Number(match[1]) : resolveHtmlCacheTtlSeconds();
  if (!Number.isFinite(ttl) || ttl <= 0) return DEFAULT_HTML_CACHE_TTL_SECONDS;
  return Math.max(MIN_HTML_CACHE_TTL_SECONDS, Math.floor(ttl));
}

async function readCacheApiPurgeGeneration(cache: Cache): Promise<number> {
  try {
    const hit = await cache.match(PURGE_GEN_REQ);
    if (!hit) return 0;
    const n = Number(await hit.text());
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

async function bumpCacheApiPurgeGeneration(cache: Cache) {
  const next = Date.now();
  memoryPurgeGeneration = next;
  try {
    await cache.put(PURGE_GEN_REQ, new Response(String(next)));
  } catch {
    // ignore
  }
}

export async function getCachedHtml(url: URL): Promise<HtmlCacheEntry | null> {
  const key = cacheKey(url);
  const now = Date.now();

  const cachesApi = getGlobalCaches();
  if (cachesApi?.default) {
    try {
      const gen = await readCacheApiPurgeGeneration(cachesApi.default);
      const req = await cacheApiRequest(url);
      const hit = await cachesApi.default.match(req);
      if (hit) {
        const storedAt = Number(hit.headers.get('x-html-cache-stored') || 0);
        const storedExp = hit.headers.get('x-html-cache-expires');
        if ((gen && (!storedAt || storedAt < gen)) || (storedExp && Number(storedExp) <= now)) {
          await cachesApi.default.delete(req).catch(() => undefined);
        } else {
          return {
            status: hit.status,
            headers: [...hit.headers.entries()],
            body: await hit.text(),
            expiresAt: storedExp
              ? Number(storedExp)
              : now + readTtlSeconds(hit.headers) * 1000,
          };
        }
      }
    } catch {
      // fall through to memory
    }
  }

  const mem = MEMORY.get(key);
  if (!mem) return null;
  if (mem.expiresAt <= now) {
    MEMORY.delete(key);
    return null;
  }
  const storedHeader = mem.headers.find(([k]) => k.toLowerCase() === 'x-html-cache-stored');
  const storedAt = Number(storedHeader?.[1] || 0);
  if (storedAt && memoryPurgeGeneration && storedAt < memoryPurgeGeneration) {
    MEMORY.delete(key);
    return null;
  }
  return mem;
}

export async function putCachedHtml(url: URL, response: Response) {
  const key = cacheKey(url);
  const body = await response.text();
  if (!body.trim()) return;
  const ttl = readTtlSeconds(response.headers);
  const expiresAt = Date.now() + ttl * 1000;
  const storedAt = Date.now();
  const headers = [...response.headers.entries()].filter(([name]) => {
    const n = name.toLowerCase();
    return n !== 'set-cookie' && n !== 'transfer-encoding';
  });
  headers.push(['x-html-cache-expires', String(expiresAt)]);
  headers.push(['x-html-cache-stored', String(storedAt)]);
  const hasCc = headers.some(([n]) => n.toLowerCase() === 'cache-control');
  if (!hasCc) {
    headers.push(['Cache-Control', `public, s-maxage=${ttl}`]);
  }

  const entry: HtmlCacheEntry = { status: response.status, headers, body, expiresAt };
  MEMORY.set(key, entry);

  const cachesApi = getGlobalCaches();
  if (cachesApi?.default) {
    try {
      const req = await cacheApiRequest(url);
      await cachesApi.default.put(
        req,
        new Response(body, { status: entry.status, headers: entry.headers })
      );
    } catch (err) {
      console.warn('[html-cache] Cache API put failed', key, err);
    }
  }
}

function siteDocumentPaths(locales: string[]) {
  // Derive from this template's revalidate-map only — no B2B-hardcoded /products|/articles.
  const prefixes = new Set<string>(['/', ...CHROME_EXTRA_PREFIXES]);
  for (const list of Object.values(COLLECTION_PATH_PREFIXES)) {
    for (const p of list) prefixes.add(p);
  }
  const out = new Set<string>();
  for (const prefix of prefixes) {
    out.add(prefix);
    for (const locale of locales) {
      if (!locale) continue;
      if (prefix === '/') out.add(`/${locale}`);
      else out.add(`/${locale}${prefix}`);
    }
  }
  return [...out];
}

function matchesPath(key: string, patterns: string[]) {
  if (patterns.includes('/*')) return true;
  const pathname = key.split('?')[0] || '/';
  return patterns.some((pattern) => {
    if (pattern.endsWith('/*')) {
      const prefix = pattern.slice(0, -1);
      return pathname.startsWith(prefix);
    }
    return pathname === pattern || pathname.startsWith(`${pattern}/`);
  });
}

async function postZonePurge(
  zoneId: string,
  token: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => null)) as
    | { success?: boolean; errors?: Array<{ message?: string }> }
    | null;
  if (!res.ok || !body?.success) {
    return {
      ok: false as const,
      skipped: false,
      detail: body?.errors?.[0]?.message || `CF purge HTTP ${res.status}`,
    };
  }
  return { ok: true as const, skipped: false, detail: 'purged' };
}

/**
 * Zone 清除：优先 files / prefixes（页级），仅 purge=all 才 purge_everything。
 * 不再因「多条 path」退化为整 host 清除。
 */
async function purgeCloudflareZone(options: {
  files: string[];
  prefixes?: string[];
  purgeEverything?: boolean;
}) {
  const zoneId = (await envAsync('CF_ZONE_ID')).trim();
  const token = (await envAsync('CF_API_TOKEN')).trim();
  if (!zoneId || !token) {
    return {
      ok: false,
      skipped: true,
      detail: 'CF_ZONE_ID/CF_API_TOKEN 未配置（需写入 secret 才能 Zone Purge）',
    };
  }

  if (options.purgeEverything || options.files.includes('/*')) {
    return postZonePurge(zoneId, token, { purge_everything: true });
  }

  const files = options.files.filter((item) => item.startsWith('http'));
  const prefixes = (options.prefixes || []).filter((item) => item.startsWith('http'));
  if (!files.length && !prefixes.length) {
    return { ok: false, skipped: true, detail: '无绝对 URL / prefix 可供 CF purge' };
  }

  const notes: string[] = [];
  // CF files 单次约 100；Free prefix 限流更严，分批
  for (let i = 0; i < files.length; i += 100) {
    const chunk = files.slice(i, i + 100);
    const r = await postZonePurge(zoneId, token, { files: chunk });
    if (!r.ok) return r;
    notes.push(`files:${chunk.length}`);
  }
  for (let i = 0; i < prefixes.length; i += 100) {
    const chunk = prefixes.slice(i, i + 100);
    const r = await postZonePurge(zoneId, token, { prefixes: chunk });
    if (!r.ok) return r;
    notes.push(`prefixes:${chunk.length}`);
  }
  return { ok: true, skipped: false, detail: notes.join('+') || 'purged' };
}

function sectionRootPrefixes(): Set<string> {
  const roots = new Set<string>();
  for (const list of Object.values(COLLECTION_PATH_PREFIXES)) {
    for (const p of list) {
      if (p && p !== '/') roots.add(p);
    }
  }
  for (const p of CHROME_EXTRA_PREFIXES) {
    if (p && p !== '/') roots.add(p);
  }
  return roots;
}

export async function purgeHtmlPaths(options: {
  paths: string[];
  locales: string[];
  defaultLocale?: string;
  siteOrigin?: string;
}): Promise<PurgeResult> {
  const defaultLocale =
    String(options.defaultLocale || options.locales[0] || 'en-US').trim() || 'en-US';
  const normalizedInputs = options.paths
    .map((p) => normalizePathname(String(p || '').trim()))
    .filter(Boolean);
  const patterns = expandPurgePaths(normalizedInputs, options.locales, defaultLocale);
  let deleted = 0;
  let usedCacheApi = false;
  let usedMemory = false;
  const origin = String(options.siteOrigin || '').replace(/\/$/, '');
  const purgeEverything = patterns.includes('/*');

  // 进程内：仅 /* 才整表清空；否则按前缀/精确匹配删
  if (purgeEverything) {
    deleted += MEMORY.size;
    MEMORY.clear();
    usedMemory = true;
    memoryPurgeGeneration = Date.now();
  } else {
    for (const key of [...MEMORY.keys()]) {
      if (matchesPath(key, patterns)) {
        MEMORY.delete(key);
        deleted += 1;
        usedMemory = true;
      }
    }
  }

  const cachesApi = getGlobalCaches();
  if (cachesApi?.default) {
    usedCacheApi = true;
    if (purgeEverything) {
      await bumpCacheApiPurgeGeneration(cachesApi.default);
    }
    const toDelete = purgeEverything
      ? siteDocumentPaths(options.locales)
      : [
          ...patterns.filter((p) => p !== '/*'),
          ...siteDocumentPaths(options.locales).filter((p) => matchesPath(p, patterns)),
        ];
    for (const pathOnly of [...new Set(toDelete)]) {
      const pathname = pathOnly.split('?')[0] || pathOnly;
      try {
        const reqUrl = origin
          ? new URL(pathname, origin)
          : new URL(pathname, 'https://html-cache.local');
        const ok = await cachesApi.default.delete(await cacheApiRequest(reqUrl));
        if (ok) deleted += 1;
      } catch {
        // ignore
      }
    }
  }

  const sectionRoots = sectionRootPrefixes();
  const pathOnly = patterns.filter((item) => item !== '/*');
  const cfFiles = purgeEverything
    ? ['/*']
    : pathOnly.map((item) => (origin ? `${origin}${item}` : item));
  // 列表根路径额外走 prefix，清掉 /products/* 等子页（单文件 purge 清不掉子 URL）
  const cfPrefixes =
    !purgeEverything && origin
      ? pathOnly
          .filter((p) => sectionRoots.has(p))
          .map((p) => `${origin}${p}`)
      : [];

  const cloudflare = await purgeCloudflareZone({
    files: cfFiles,
    prefixes: cfPrefixes,
    purgeEverything,
  });

  const mode: PurgeResult['mode'] =
    cloudflare.ok && (usedMemory || usedCacheApi)
      ? 'mixed'
      : cloudflare.ok
        ? 'cloudflare-api'
        : usedCacheApi
          ? 'cache-api'
          : 'memory';

  lastPurge = {
    paths: patterns.includes('/*') ? ['/*', ...siteDocumentPaths(options.locales)] : patterns,
    deleted,
    mode,
    cloudflare,
    at: Date.now(),
  };
  return lastPurge;
}
