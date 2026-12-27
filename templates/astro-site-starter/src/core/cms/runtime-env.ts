/**
 * 运行时环境变量读取：优先 Cloudflare Workers/Pages runtime env，其次 import.meta.env，
 * 再次 site.config.json。Deploy 注入的 PUBLIC_* / SITE_KEY 为生产真源。
 */
import siteConfig from '@/data/site.config.json';

type EnvMap = Record<string, unknown>;

export type SiteConfigShape = {
  siteKey: string;
  displayName: string;
  siteOrigin?: string;
  dataSource?: string;
  theme?: string;
  defaultLocale?: string;
  locales?: string[];
  cache?: { revalidateSeconds?: number; revalidateSecretEnv?: string };
  hooks?: { revalidateUrl?: string };
  brand?: {
    primaryColor?: string;
    accentColor?: string;
    surfaceMode?: string;
    tagline?: string;
    /** 蓝图上传的站点 Logo（相对 public/ 或 /media/） */
    logo?: string;
  };
  aiCrawlers?: {
    allowSearch?: boolean;
    disallowTraining?: boolean;
  };
  customHeadScript?: string;
  /** CRM 官方挂件开关（与 conversionDock 同模式，由 CrmChatWidget 读取） */
  crmWidget?: { enabled?: boolean; origin?: string; siteId?: string };
  /** 会员登录态只读挂件（CMS /embed/member-status.js） */
  memberAuthWidget?: {
    enabled?: boolean;
    origin?: string;
    siteKey?: string;
    theme?: 'official' | 'naked' | string;
    mount?: 'header-left' | 'header-right' | 'custom' | string;
  };
};

let cachedCfEnv: EnvMap | null | undefined;

async function loadCloudflareEnv(): Promise<EnvMap | null> {
  if (cachedCfEnv !== undefined) return cachedCfEnv;
  try {
    const mod = await import('cloudflare:workers');
    const env = (mod as { env?: EnvMap }).env;
    cachedCfEnv = env && typeof env === 'object' ? env : null;
  } catch {
    cachedCfEnv = null;
  }
  return cachedCfEnv;
}

function fromImportMeta(name: string): string {
  const bag = import.meta.env as Record<string, unknown>;
  const val = bag?.[name];
  return val == null ? '' : String(val).trim();
}

export async function warmRuntimeEnv(): Promise<void> {
  await loadCloudflareEnv();
}

export function envSync(name: string): string {
  if (cachedCfEnv && typeof cachedCfEnv[name] === 'string') {
    return String(cachedCfEnv[name]).trim();
  }
  return fromImportMeta(name);
}

export async function envAsync(name: string): Promise<string> {
  const cf = await loadCloudflareEnv();
  if (cf && typeof cf[name] === 'string') {
    const val = String(cf[name]).trim();
    if (val) return val;
  }
  return fromImportMeta(name);
}

export async function getCloudflareEnv(): Promise<EnvMap | null> {
  return loadCloudflareEnv();
}

/** 原始 JSON（不含 env 覆盖） */
export function getSiteConfig(): SiteConfigShape {
  return siteConfig as SiteConfigShape;
}

/**
 * Deploy / Pages env 覆盖后的站点配置。
 * - SITE_KEY → siteKey
 * - PUBLIC_SITE_DISPLAY_NAME → displayName
 * - PUBLIC_BRAND_TAGLINE / PRIMARY_COLOR → brand
 * - PUBLIC_THEME → theme（DaisyUI data-theme 名，非主题包）
 * - PUBLIC_SITE_URL → siteOrigin
 */
export function getResolvedSiteConfig(): SiteConfigShape {
  const base = getSiteConfig();
  const brand = { ...(base.brand || {}) };
  const tagline = envSync('PUBLIC_BRAND_TAGLINE');
  const primary = envSync('PUBLIC_BRAND_PRIMARY_COLOR');
  if (tagline) brand.tagline = tagline;
  if (primary) brand.primaryColor = primary;

  return {
    ...base,
    siteKey: envSync('SITE_KEY') || base.siteKey || 'demo',
    displayName: envSync('PUBLIC_SITE_DISPLAY_NAME') || base.displayName || base.siteKey || 'Site',
    siteOrigin: envSync('PUBLIC_SITE_URL') || base.siteOrigin || '',
    theme: envSync('PUBLIC_THEME') || base.theme || 'brand',
    brand,
    aiCrawlers: {
      allowSearch: base.aiCrawlers?.allowSearch !== false,
      disallowTraining: base.aiCrawlers?.disallowTraining !== false,
    },
  };
}

export function getSiteKey(): string {
  return getResolvedSiteConfig().siteKey;
}

export function getSiteOrigin(fallbackOrigin = ''): string {
  const raw = getResolvedSiteConfig().siteOrigin || fallbackOrigin;
  return raw.replace(/\/$/, '').trim();
}

export function getDisplayName(fallback = ''): string {
  return getResolvedSiteConfig().displayName || fallback || getSiteKey();
}

/**
 * 数据源模式（环境变量 PUBLIC_DATA_SOURCE 优先，否则 site.config.json）：
 * - mock：本地 seed 数据源（经 cmsFetchData → seed transport）
 * - cms：后端 CMS（优先 Service Binding 内网，PUBLIC_CMS_API_BASE 兜底）
 */
export function getDataSourceMode(): 'mock' | 'cms' {
  const override = envSync('PUBLIC_DATA_SOURCE').toLowerCase();
  if (override === 'cms' || override === 'mock') return override;
  return getSiteConfig().dataSource === 'cms' ? 'cms' : 'mock';
}
