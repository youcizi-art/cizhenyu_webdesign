/**
 * 公开 HTML：同时声明共享缓存（s-maxage）与边缘专用 TTL（CDN-Cache-Control），
 * 目标是 Pages/边缘 HIT 时可不进 Function；Worker 内 Cache API 仅作回落。
 */
import { getSiteKey } from '@/core/cms/runtime-env';
import { resolveHtmlCacheTtlSeconds } from './ttl';

export function applyCacheHeaders(headers: Headers, revalidateSeconds?: number) {
  const ttl = resolveHtmlCacheTtlSeconds(revalidateSeconds);
  const swr = Math.max(86_400, Math.floor(ttl / 2));
  headers.set(
    'Cache-Control',
    `public, s-maxage=${ttl}, stale-while-revalidate=${swr}`
  );
  headers.set('CDN-Cache-Control', `public, max-age=${ttl}`);
  headers.set('Cache-Tag', `site-${getSiteKey()}`);
}

/** API / 私有响绝不进入公共 HTML 长缓存 */
export function applyApiNoStoreHeaders(headers: Headers) {
  headers.set('Cache-Control', 'private, no-store');
  headers.set('CDN-Cache-Control', 'no-store');
}
