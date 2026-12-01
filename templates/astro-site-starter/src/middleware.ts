import { defineMiddleware } from 'astro:middleware';
import {
  getCachedHtml,
  putCachedHtml,
  shouldUseHtmlCache,
} from '@/core/cache/html-cache';
import { envAsync, warmRuntimeEnv } from '@/core/cms/runtime-env';
import {
  buildLocalizedPath,
  getDefaultLocale,
  isSupportedLocale,
} from '@/core/i18n/locale';

/**
 * 运行时 env 预热 + 域名跳转 + 语种归一 + HTML 回落缓存。
 *
 * 主缓存目标：边缘 CDN（CDN-Cache-Control / s-maxage）HIT 时本 middleware 不执行。
 * 当请求仍进入 Function 时，Worker Cache API 仅作同 colo 回落，避免重复打 CMS。
 */
export const onRequest = defineMiddleware(async (context, next) => {
  await warmRuntimeEnv();
  const { request } = context;
  const url = new URL(request.url);

  const redirectConfigRaw = await envAsync('REDIRECT_CONFIG');
  if (redirectConfigRaw) {
    try {
      const cfg = JSON.parse(redirectConfigRaw);
      const host = url.hostname.toLowerCase();
      const fromList = ((cfg.from_domains || cfg.fromDomains || []) as string[]).map((d) =>
        d.toLowerCase()
      );
      const target = String(cfg.target_domain || cfg.targetDomain || '').toLowerCase();
      if (target && fromList.includes(host) && host !== target) {
        const targetUrl = new URL(url.pathname + url.search, `https://${target}`);
        return context.redirect(targetUrl.href, cfg.status_code || cfg.statusCode || 301);
      }
    } catch {
      // ignore bad REDIRECT_CONFIG
    }
  }

  if (request.method !== 'GET') return next();
  if (url.pathname.startsWith('/api/')) return next();

  // ARD / legacy ai-catalog：未提供清单时必须真 404（避免回落 HTML 导致 Lighthouse 扣分）
  if (isAbsentAgentCatalogPath(url.pathname)) {
    return new Response(null, {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'CDN-Cache-Control': 'public, max-age=300',
        'X-Agent-Catalog': 'absent',
      },
    });
  }

  if (!context.locals.localeRoutingDone) {
    context.locals.localeRoutingDone = true;
    const bypassLocale =
      url.pathname === '/robots.txt' ||
      url.pathname === '/sitemap.xml' ||
      url.pathname === '/llms.txt' ||
      url.pathname.startsWith('/.well-known/') ||
      url.pathname.startsWith('/_astro/') ||
      /\.[a-z0-9]{2,5}$/i.test(url.pathname);

    if (!bypassLocale) {
      const segs = url.pathname.split('/').filter(Boolean);
      const defLocale = getDefaultLocale();
      if (segs.length === 0) {
        return context.redirect(buildLocalizedPath(defLocale, '/') + url.search, 302);
      }
      if (!isSupportedLocale(segs[0])) {
        return context.redirect(buildLocalizedPath(defLocale, url.pathname) + url.search, 302);
      }
    }
  }

  if (context.locals.htmlCacheOwned) {
    return next();
  }

  return runWithHtmlCache(context, url, next);
});

type MwContext = {
  request: Request;
  locals: App.Locals & {
    runtime?: { ctx?: { waitUntil?: (p: Promise<unknown>) => void } };
    cfContext?: { waitUntil?: (p: Promise<unknown>) => void };
  };
};

function isAbsentAgentCatalogPath(pathname: string): boolean {
  return (
    pathname === '/.well-known/ard.json' ||
    pathname === '/.well-known/ai-catalog.json'
  );
}

function scheduleBackground(context: MwContext, task: Promise<unknown>) {
  const waitUntil =
    context.locals?.runtime?.ctx?.waitUntil || context.locals?.cfContext?.waitUntil;
  if (typeof waitUntil === 'function') {
    waitUntil(task);
    return;
  }
  void task;
}

async function runWithHtmlCache(
  context: MwContext,
  url: URL,
  next: () => Promise<Response> | Response
) {
  const useCache = shouldUseHtmlCache();
  if (useCache) {
    const cached = await getCachedHtml(url);
    if (cached && cached.body.trim().length > 0) {
      const headers = new Headers(cached.headers);
      headers.set('X-HTML-Cache', 'HIT');
      headers.set('X-HTML-Cache-Layer', 'worker-cache');
      return new Response(cached.body, { status: cached.status, headers });
    }
  }

  const response = await next();
  const contentType = response.headers.get('content-type') || '';
  if (!useCache || !response.ok || !contentType.includes('text/html')) {
    if (!useCache && contentType.includes('text/html')) {
      const buf = await response.arrayBuffer();
      const headers = new Headers(response.headers);
      headers.set('X-HTML-Cache', 'BYPASS');
      return new Response(buf, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
    return response;
  }

  const buf = await response.arrayBuffer();
  const empty = buf.byteLength === 0;
  const headers = new Headers(response.headers);
  if (empty) {
    headers.set('Cache-Control', 'private, no-store');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('X-HTML-Cache', 'BYPASS');
    headers.set('X-HTML-Cache-Layer', 'ssr-empty');
    return new Response(buf, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  headers.set('X-HTML-Cache', 'MISS');
  headers.set('X-HTML-Cache-Layer', 'ssr');
  const out = new Response(buf, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  scheduleBackground(
    context,
    putCachedHtml(url, out.clone()).catch(() => undefined)
  );
  return out;
}
