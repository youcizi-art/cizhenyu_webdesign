import { defineMiddleware } from 'astro:middleware';
import { getCachedHtml, putCachedHtml, shouldUseHtmlCache } from '@/core/cache/html-cache';
import { envAsync, warmRuntimeEnv } from '@/core/cms/runtime-env';
import {
  getDefaultLocale,
  isSupportedLocale,
  normalizeLocaleCode,
} from '@/core/i18n/locale';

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

type MwContextCache = {
  request: Request;
  locals: App.Locals & {
    runtime?: { ctx?: { waitUntil?: (p: Promise<unknown>) => void } };
    cfContext?: { waitUntil?: (p: Promise<unknown>) => void };
  };
};

async function runWithHtmlCache(
  context: MwContextCache,
  url: URL,
  next: () => Promise<Response> | Response,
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
    return response;
  }
  const buf = await response.arrayBuffer();
  if (buf.byteLength === 0) return response;
  const headers = new Headers(response.headers);
  headers.set('X-HTML-Cache', 'MISS');
  const out = new Response(buf, { status: response.status, statusText: response.statusText, headers });
  const waitUntil =
    context.locals?.runtime?.ctx?.waitUntil || context.locals?.cfContext?.waitUntil;
  const task = putCachedHtml(url, out.clone()).catch(() => undefined);
  if (typeof waitUntil === 'function') waitUntil(task);
  else void task;
  return out;
}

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

  if (!context.locals.localeRoutingDone) {
    context.locals.localeRoutingDone = true;
    const bypassLocale =
      url.pathname === '/robots.txt' ||
      url.pathname === '/sitemap.xml' ||
      url.pathname === '/llms.txt' ||
      url.pathname === '/llms-full.txt' ||
      url.pathname === '/rss.xml' ||
      url.pathname.startsWith('/.well-known/') ||
      url.pathname.startsWith('/_astro/') ||
      /\.[a-z0-9]{2,5}$/i.test(url.pathname);

    if (!bypassLocale) {
      const segs = url.pathname.split('/').filter(Boolean);
      const defLocale = getDefaultLocale();
      const first = segs[0] || '';
      if (first && isSupportedLocale(first)) {
        // /{defaultLocale}/... → 301 到无前缀规范路径（SEO 唯一入口）
        if (normalizeLocaleCode(first) === defLocale) {
          const rest = segs.slice(1);
          const canonical = rest.length ? `/${rest.join('/')}` : '/';
          return context.redirect(canonical + url.search, 301);
        }
        // 非默认语种前缀：放行
      } else {
        // 无语种前缀 → rewrite 到 /{defaultLocale}/...（浏览器 URL 仍为 /）
        const suffix = segs.length ? `/${segs.join('/')}` : '';
        const target = new URL(url.href);
        target.pathname = `/${defLocale}${suffix}`;
        context.locals.htmlCacheOwned = true;
        return runWithHtmlCache(context, url, () => context.rewrite(target));
      }
    }
  }

  if (context.locals.htmlCacheOwned) {
    return next();
  }

  return runWithHtmlCache(context, url, next);
});
