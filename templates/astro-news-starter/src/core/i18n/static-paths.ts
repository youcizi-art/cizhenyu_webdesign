import { getSupportedLocales } from './locale';

export function localeStaticPaths() {
  return getSupportedLocales().map((locale) => ({ params: { locale } }));
}

export async function localeSlugStaticPaths(
  loadItems: (locale: string) => Promise<Array<{ slug?: string } | null | undefined>>,
) {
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
