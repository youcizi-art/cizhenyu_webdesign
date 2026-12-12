import type { Data } from '@puckeditor/core';

export interface MultiLocalePageDoc {
  pageKey: string;
  route: string;
  locales: Record<string, Data>;
}

const pageModules = import.meta.glob<MultiLocalePageDoc>('@seed/pages/*.json', {
  eager: true,
  import: 'default',
});

export function listSeedPageKeys(): string[] {
  return Object.keys(pageModules)
    .map((p) => {
      const m = p.match(/\/([^/]+)\.json$/);
      return m ? m[1] : '';
    })
    .filter(Boolean);
}

export function loadSeedPageAst(pageKey: string, locale: string): Data | null {
  const cleanKey = String(pageKey || 'home').replace(/[^a-zA-Z0-9-_]/g, '');
  const matchEntry = Object.entries(pageModules).find(([path]) =>
    path.endsWith(`/${cleanKey}.json`),
  );
  if (!matchEntry) return null;
  const doc = matchEntry[1];
  if (!doc || typeof doc !== 'object') return null;
  const locales = doc.locales || {};
  return (
    locales[locale] ||
    locales['en-US'] ||
    Object.values(locales)[0] ||
    null
  );
}
