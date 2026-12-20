import { getSupportedLocales } from './locale';

/**
 * 纯静态 Pages 构建（CIZHENYU_DEPLOY_TARGET=pages）为 true；
 * CMS / Workers 构建为 false → 页面 on-demand SSR，靠边缘长缓存 + revalidate 按 URL 更新。
 */
export const PRERENDER_STATIC = import.meta.env.CIZHENYU_IS_PAGES === '1';

export function localeStaticPaths() {
  if (!PRERENDER_STATIC) return [];
  return getSupportedLocales().map((locale) => ({ params: { locale } }));
}

export async function localeSlugStaticPaths(
  loadItems: (locale: string) => Promise<Array<{ slug?: string } | null | undefined>>,
) {
  if (!PRERENDER_STATIC) return [];
  const out: Array<{ params: { locale: string; slug: string } }> = [];
  for (const locale of getSupportedLocales()) {
    const items = await loadItems(locale);
    for (const item of items || []) {
      const slug = String(item?.slug || '').trim();
      if (slug) out.push({ params: { locale, slug } });
    }
  }
  return out;
}
