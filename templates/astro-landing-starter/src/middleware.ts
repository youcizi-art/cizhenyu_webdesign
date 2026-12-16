import { defineMiddleware } from 'astro:middleware';
import { getCachedHtml, putCachedHtml, shouldUseHtmlCache } from '@/core/cache/html-cache';
import { envAsync, getSiteConfig, warmRuntimeEnv } from '@/core/cms/runtime-env';
import { buildLocalizedPath, getDefaultLocale, isSupportedLocale } from '@/core/i18n/locale';

type MwContext = {
  request: Request;
  locals: App.Locals & {
    runtime?: { ctx?: { waitUntil?: (p: Promise<unknown>) => void } };
    cfContext?: { waitUntil?: (p: Promise<unknown>) => void };
  };
};

function scheduleBackground(context: MwContext, task: Promise<unknown>) {
  const waitUntil =
    context.locals?.runtime?.ctx?.waitUntil || context.locals?.cfContext?.waitUntil;
  if (typeof waitUntil === 'function') {
    waitUntil(task);
    return;
  }
  void task;
}

/**
 * 单页落地页中间件（对齐 B2B 边缘缓存与 waitUntil 保护，默认根路径 `/` 免 302 直出以保留 UTM 参数）。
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
      // ignore
    }
  }

  if (request.method !== 'GET') return next();
  if (url.pathname.startsWith('/api/')) return next();

  if (url.pathname === '/.well-known/ard.json' || url.pathname === '/.well-known/ai-catalog.json') {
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

  const siteCfg = getSiteConfig() as Record<string, unknown>;
  const routingMode = String(siteCfg.routingMode || 'prefix_except_default');
  if (!context.locals.localeRoutingDone && routingMode === 'prefix_always') {
    context.locals.localeRoutingDone = true;
    const bypass =
      url.pathname === '/robots.txt' ||
      url.pathname === '/sitemap.xml' ||
      url.pathname === '/llms.txt' ||
      url.pathname.startsWith('/_astro/') ||
      /\.[a-z0-9]{2,5}$/i.test(url.pathname);
    if (!bypass) {
      const segs = url.pathname.split('/').filter(Boolean);
      const defLocale = getDefaultLocale();
      if (segs.length === 0 || !isSupportedLocale(segs[0])) {
        return context.redirect(buildLocalizedPath(defLocale, url.pathname) + url.search, 302);
      }
    }
  }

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
      return new Response(buf, { status: response.status, statusText: response.statusText, headers });
    }
    return response;
  }

  const buf = await response.arrayBuffer();
  const headers = new Headers(response.headers);
  if (buf.byteLength === 0) {
    headers.set('Cache-Control', 'private, no-store');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('X-HTML-Cache', 'BYPASS');
    headers.set('X-HTML-Cache-Layer', 'ssr-empty');
    return new Response(buf, { status: response.status, statusText: response.statusText, headers });
  }

  headers.set('X-HTML-Cache', 'MISS');
  headers.set('X-HTML-Cache-Layer', 'ssr');
  const out = new Response(buf, { status: response.status, statusText: response.statusText, headers });
  scheduleBackground(context as MwContext, putCachedHtml(url, out.clone()).catch(() => undefined));
  return out;
});
