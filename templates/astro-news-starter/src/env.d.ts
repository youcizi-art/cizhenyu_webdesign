/// <reference path="../.astro/types.d.ts" />

declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>;
  export function waitUntil(promise: Promise<unknown>): void;
}

declare namespace App {
  interface Locals {
    /** middleware 语种路由已处理（防止 rewrite 二次进入形成循环） */
    localeRoutingDone?: boolean;
    htmlCacheOwned?: boolean;
    runtime?: {
      ctx?: {
        waitUntil?: (promise: Promise<unknown>) => void;
      };
      env?: Record<string, unknown>;
    };
    cfContext?: {
      waitUntil?: (promise: Promise<unknown>) => void;
    };
  }
}

interface ImportMetaEnv {
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_SITE_DISPLAY_NAME?: string;
  readonly PUBLIC_BRAND_TAGLINE?: string;
  readonly PUBLIC_BRAND_PRIMARY_COLOR?: string;
  readonly PUBLIC_THEME?: string;
  readonly PUBLIC_CMS_API_BASE?: string;
  readonly PUBLIC_CMS_API_PREFIX?: string;
  readonly PUBLIC_MEDIA_BASE?: string;
  readonly PUBLIC_DATA_SOURCE?: string;
  readonly SITE_KEY?: string;
  readonly REVALIDATE_SECRET?: string;
  readonly HTML_CACHE_IN_DEV?: string;
  readonly DISABLE_HTML_CACHE?: string;
  readonly HTML_CACHE_EPOCH?: string;
  readonly HTML_CACHE_TTL_SECONDS?: string;
  readonly CF_ZONE_ID?: string;
  readonly CF_API_TOKEN?: string;
  readonly REDIRECT_CONFIG?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
