/**
 * Generic CMS seed ↔ contract alignment (all sites, all logicals — not site-specific).
 * Prevents Deploy inject failures「缺失集合: {ns}_{logical}」when any seed/*.json exists
 * outside collections.contract.ts (Agent-added chrome bags, custom collections, etc.).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SEED_SYSTEM_LOCALE_KEYS = new Set([
  'id',
  'locale',
  'language_group_key',
  'created_at',
  'updated_at',
  'created_by',
  'updated_by',
]);

function readJsonSafe(file, fallback = null) {
  try {
    if (!existsSync(file)) return fallback;
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/** Infer CMS text/json fields from seed locale payloads so inject can map 1:1. */
export function inferCmsFieldsFromSeedDoc(seedDoc) {
  const keys = new Set();
  const items = Array.isArray(seedDoc?.items) ? seedDoc.items : [];
  for (const item of items) {
    const locales = item?.locales && typeof item.locales === 'object' ? item.locales : {};
    for (const loc of Object.values(locales)) {
      if (!loc || typeof loc !== 'object') continue;
      for (const k of Object.keys(loc)) {
        if (SEED_SYSTEM_LOCALE_KEYS.has(k)) continue;
        keys.add(k);
      }
    }
  }
  const fields = [];
  let listDisplaySet = false;
  for (const name of [...keys].sort()) {
    let isObject = false;
    for (const item of items) {
      const locales = item?.locales && typeof item.locales === 'object' ? item.locales : {};
      for (const loc of Object.values(locales)) {
        if (loc && typeof loc === 'object' && loc[name] !== null && typeof loc[name] === 'object') {
          isObject = true;
          break;
        }
      }
      if (isObject) break;
    }
    const field = {
      name,
      label: name,
      type: isObject ? 'json' : 'text',
      isListDisplay: !listDisplaySet && !isObject,
    };
    if (field.isListDisplay) listDisplaySet = true;
    fields.push(field);
    if (fields.length >= 80) break;
  }
  if (!fields.some((f) => f.name === 'status')) {
    fields.push({
      name: 'status',
      label: '发布状态',
      type: 'select',
      options: ['draft', 'published'],
      defaultValue: 'published',
      isListDisplay: !listDisplaySet,
    });
  }
  return fields;
}

/**
 * @returns {Array<{ logical: string, collectionSlug: string, file: string, doc: object }>}
 */
export function listSeedCollectionDocs(siteDir) {
  const seedDir = join(siteDir, 'seed');
  if (!existsSync(seedDir)) return [];
  const out = [];
  for (const ent of readdirSync(seedDir, { withFileTypes: true })) {
    if (!ent.isFile() || !ent.name.endsWith('.json') || ent.name === 'seed.manifest.json') continue;
    const logical = ent.name.replace(/\.json$/i, '').replace(/-/g, '_');
    const file = join(seedDir, ent.name);
    const doc = readJsonSafe(file, null);
    if (!doc || typeof doc !== 'object' || !Array.isArray(doc.items)) continue;
    const collectionSlug = String(doc.collectionSlug || '').trim();
    out.push({ logical, collectionSlug, file, doc });
  }
  return out;
}

function buildCollectionContractForSeedSync(ns, logical, seedDoc) {
  const inferred = inferCmsFieldsFromSeedDoc(seedDoc);
  const fields =
    inferred.length > 0
      ? inferred
      : [
          { name: 'title', label: 'Title', type: 'text', required: true, isListDisplay: true },
          {
            name: 'status',
            label: '发布状态',
            type: 'select',
            options: ['draft', 'published'],
            defaultValue: 'published',
          },
        ];
  // Heuristic chrome bags → settings/single_form; everything else → content/list.
  // Works for arbitrary logical names (not hard-coded to one customer site).
  const chromeLogicals = new Set(['ui_strings', 'translation_fields', 'i18n_strings', 'chrome_copy']);
  const chrome = chromeLogicals.has(logical);
  return {
    logical,
    name: logical.replace(/_/g, ' '),
    modelSlug: `${ns}_${logical}`,
    reuseGlobalModel: false,
    groupSubPath: chrome ? 'settings' : 'content',
    presentationMode: chrome ? 'single_form' : 'list',
    apiMode: 'public_read',
    fields,
  };
}

/**
 * Merge seed-only logicals into contract collections.
 * @returns {{ collections: object[], added: string[], ns: string }}
 */
export function reconcileCollectionsWithSeed(siteDir, collections = []) {
  const siteCfg = readJsonSafe(join(siteDir, 'src', 'data', 'site.config.json'), {});
  const ns = String(siteCfg.siteKey || '')
    .trim()
    .replace(/-/g, '_');
  if (!ns) {
    return { collections: Array.isArray(collections) ? collections : [], added: [], ns: '' };
  }

  const base = Array.isArray(collections) ? collections.map((c) => ({ ...c })) : [];
  const byLogical = new Map(base.map((c) => [String(c.logical || ''), c]));
  const added = [];

  for (const { logical, doc } of listSeedCollectionDocs(siteDir)) {
    if (!logical || byLogical.has(logical)) continue;
    const col = buildCollectionContractForSeedSync(ns, logical, doc);
    base.push(col);
    byLogical.set(logical, col);
    added.push(logical);
  }
  return { collections: base, added, ns };
}

/** Persist reconciled collections into collections.contract.ts */
export function persistCollectionsContract(siteDir, collections) {
  const list = Array.isArray(collections) ? collections : [];
  const siteCfg = readJsonSafe(join(siteDir, 'src', 'data', 'site.config.json'), {});
  const ns = String(siteCfg.siteKey || '').replace(/-/g, '_');
  const contractPath = join(siteDir, 'src', 'data', 'contracts', 'collections.contract.ts');
  mkdirSync(resolve(contractPath, '..'), { recursive: true });
  const body = `/**
 * 站点数据集合与字段契约（WebDesign reconcile：契约 ∪ seed/*.json）。
 * 命名空间：${ns}_* · 集合数：${list.length}
 */

export interface CmsFieldSpec {
  name: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'number'
    | 'richtext'
    | 'image'
    | 'media'
    | 'json'
    | 'relation_single'
    | 'relation_multi'
    | 'reference'
    | 'multi_image'
    | 'multi_file'
    | 'radio'
    | 'select'
    | 'multi_select'
    | 'checkbox';
  required?: boolean;
  options?: Array<string | { label: string; value: string }>;
  defaultValue?: unknown;
  isListDisplay?: boolean;
  ui?: { group?: '_seo' | '_schema' | '_geo' };
}

export interface CmsCollectionContract {
  logical: string;
  name: string;
  modelSlug: string;
  reuseGlobalModel: boolean;
  groupSubPath: string;
  presentationMode: 'list' | 'single_form';
  apiMode: 'public_read' | 'submit_only' | 'member_write' | 'member_read';
  fields: CmsFieldSpec[];
}

export const SITE_COLLECTIONS_CONTRACT: CmsCollectionContract[] = ${JSON.stringify(list, null, 2)};
`;
  writeFileSync(contractPath, body, 'utf8');
  return contractPath;
}

/**
 * After blueprint materialize / before deploy: sync contract + enabledModules from disk seeds.
 * @returns {{ added: string[], collections: object[] }}
 */
export function syncContractAndModulesFromSeed(siteDir, collections = []) {
  const reconciled = reconcileCollectionsWithSeed(siteDir, collections);
  if (reconciled.added.length) {
    persistCollectionsContract(siteDir, reconciled.collections);
    const siteCfgPath = join(siteDir, 'src', 'data', 'site.config.json');
    const siteCfg = readJsonSafe(siteCfgPath, {});
    const mods = Array.isArray(siteCfg.enabledModules) ? siteCfg.enabledModules.map(String) : [];
    let changed = false;
    for (const logical of reconciled.added) {
      if (!mods.includes(logical)) {
        mods.push(logical);
        changed = true;
      }
    }
    if (changed) {
      writeFileSync(
        siteCfgPath,
        `${JSON.stringify({ ...siteCfg, enabledModules: mods }, null, 2)}\n`,
        'utf8',
      );
    }
    // Keep blueprint selectedModules in sync when present
    const bpPath = join(siteDir, 'src', 'data', 'site.blueprint.json');
    const bp = readJsonSafe(bpPath, null);
    if (bp && typeof bp === 'object') {
      const selected = Array.isArray(bp.selectedModules) ? bp.selectedModules.map(String) : [];
      let bpChanged = false;
      for (const logical of reconciled.added) {
        if (!selected.includes(logical)) {
          selected.push(logical);
          bpChanged = true;
        }
      }
      if (bpChanged) {
        writeFileSync(
          bpPath,
          `${JSON.stringify({ ...bp, selectedModules: selected }, null, 2)}\n`,
          'utf8',
        );
      }
    }
  }
  return reconciled;
}
