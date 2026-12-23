/**
 * 本地 seed 文档注册表（按 logical 名）。仅 seed-transport 使用。
 */
import companySeed from '@seed/company_info.json';
import docPageSeed from '@seed/doc_page.json';
import questionSeed from '@seed/question.json';
import answerSeed from '@seed/answer.json';
import entitySeed from '@seed/entity.json';
import faqSeed from '@seed/faq.json';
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
  doc_page: docPageSeed as unknown as SeedDocument,
  question: questionSeed as unknown as SeedDocument,
  answer: answerSeed as unknown as SeedDocument,
  entity: entitySeed as unknown as SeedDocument,
  faq: faqSeed as unknown as SeedDocument,
  nav_menu_item: navMenuItemSeed as unknown as SeedDocument,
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
