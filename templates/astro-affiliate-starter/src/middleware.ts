import { defineMiddleware } from 'astro:middleware';
import {
  getCachedHtml,
  putCachedHtml,
  shouldUseHtmlCache,
} from '@/core/cache/html-cache';
import { envAsync, warmRuntimeEnv } from '@/core/cms/runtime-env';
import {
  getDefaultLocale,
  isSupportedLocale,
  normalizeLocaleCode,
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

  // 动静分层缓存保护：携带会员会话 Cookie 或访问会员/登录/发帖动态路由时自动旁路 48h 公共 HTML 缓存，防止多用户状态串号
  if (shouldBypassPublicCacheForMember(request, url.pathname)) {
    context.locals.htmlCacheOwned = true;
    const response = await next();
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'private, no-store');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('X-HTML-Cache', 'BYPASS-AUTH');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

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

/** 识别会员登录态 Cookie 或动态交互路径（轻论坛/问答/会员中心），自动绕过公共边缘 HTML 缓存 */
function shouldBypassPublicCacheForMember(request: Request, pathname: string): boolean {
  if (/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:account|auth|login|register|member|dashboard|submit|new-thread)(?:\/|$)/i.test(pathname)) {
    return true;
  }
  const cookie = request.headers.get('cookie') || '';
  return /(?:^|;\s*)(?:cz_member_token|member_session|payload-token|cms_member)=/i.test(cookie);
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
