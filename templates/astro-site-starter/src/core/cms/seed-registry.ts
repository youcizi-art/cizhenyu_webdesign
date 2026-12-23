/**
 * 本地 seed 文档注册表（按 logical 名）。仅 seed-transport 使用。
 */
import companySeed from '@seed/company_info.json';
import contentBlockSeed from '@seed/content_block.json';
import productSeed from '@seed/product.json';
import articleSeed from '@seed/article.json';
import faqSeed from '@seed/faq.json';
import caseStudySeed from '@seed/case_study.json';
import industrySeed from '@seed/industry.json';
import resourceSeed from '@seed/resource.json';
import navMenuItemSeed from '@seed/nav_menu_item.json';

export type SeedEntry = {
  languageGroupKey: string;
  locales: Record<string, Record<string, unknown>>;
};

export type SeedDocument = {
  collectionSlug: string;
  items: SeedEntry[];
};

const REGISTRY: Record<string, SeedDocument> = {
  company_info: companySeed as unknown as SeedDocument,
  content_block: contentBlockSeed as unknown as SeedDocument,
  product: productSeed as unknown as SeedDocument,
  article: articleSeed as unknown as SeedDocument,
  faq: faqSeed as unknown as SeedDocument,
  case_study: caseStudySeed as unknown as SeedDocument,
  industry: industrySeed as unknown as SeedDocument,
  resource: resourceSeed as unknown as SeedDocument,
  nav_menu_item: navMenuItemSeed as unknown as SeedDocument,
  inquiry: { collectionSlug: 'inquiry', items: [] },
};

/** 解析 `{ns}_{logical}` 或裸 `logical` → 注册表文档 */
export function getSeedDocument(slugOrLogical: string): SeedDocument | null {
  const raw = String(slugOrLogical || '').trim();
  if (!raw) return null;
  if (REGISTRY[raw]) return REGISTRY[raw];
  const parts = raw.split('_');
  for (let i = 1; i < parts.length; i++) {
    const candidate = parts.slice(i).join('_');
    if (REGISTRY[candidate]) return REGISTRY[candidate];
  }
  return null;
}

export function listSeedLogicals(): string[] {
  return Object.keys(REGISTRY);
}
