/**
 * HTML 常态缓存 TTL：默认 48h，最低 24h。
 * 新鲜度靠 CMS webhook /api/revalidate 的 paths / collections / purge（单条·局部·全量），不靠短 TTL。
 *
 * 优先级：显式 override → Deploy 注入的 HTML_CACHE_TTL_SECONDS → site.config.cache.revalidateSeconds → 默认 48h。
 */
import { envSync, getSiteConfig } from '@/core/cms/runtime-env';

export const DEFAULT_HTML_CACHE_TTL_SECONDS = 172_800;
export const MIN_HTML_CACHE_TTL_SECONDS = 86_400;

export function resolveHtmlCacheTtlSeconds(override?: number): number {
  const cfg = getSiteConfig();
  const fromEnv = Number(envSync('HTML_CACHE_TTL_SECONDS'));
  const fromConfig = Number(cfg.cache?.revalidateSeconds);
  const raw =
    Number.isFinite(override) && (override as number) > 0
      ? Number(override)
      : Number.isFinite(fromEnv) && fromEnv > 0
        ? fromEnv
        : Number.isFinite(fromConfig) && fromConfig > 0
          ? fromConfig
          : DEFAULT_HTML_CACHE_TTL_SECONDS;
  return Math.max(MIN_HTML_CACHE_TTL_SECONDS, Math.floor(raw));
}
