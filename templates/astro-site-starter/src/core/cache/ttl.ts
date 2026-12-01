/**
 * HTML 常态缓存 TTL：默认 48h，最低 24h。
 * 新鲜度靠 CMS webhook /api/revalidate purge，不靠短 TTL。
 */
import { getSiteConfig } from '@/core/cms/runtime-env';

export const DEFAULT_HTML_CACHE_TTL_SECONDS = 172_800;
export const MIN_HTML_CACHE_TTL_SECONDS = 86_400;

export function resolveHtmlCacheTtlSeconds(override?: number): number {
  const cfg = getSiteConfig() as { cache?: { revalidateSeconds?: number } };
  const fromConfig = Number(cfg.cache?.revalidateSeconds);
  const raw =
    Number.isFinite(override) && (override as number) > 0
      ? Number(override)
      : Number.isFinite(fromConfig) && fromConfig > 0
        ? fromConfig
        : DEFAULT_HTML_CACHE_TTL_SECONDS;
  return Math.max(MIN_HTML_CACHE_TTL_SECONDS, Math.floor(raw));
}
