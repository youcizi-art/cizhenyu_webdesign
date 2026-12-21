/**
 * 多站点类型独立模板注册与元数据解析中心：
 * - 每种站点类型对应 templates/ 下独立的完整 Astro 工程目录；
 * - 现有 B2B 模板 (astro-site-starter) 保持原样不变；
 * - 各新模板通过根目录 template.manifest.json 自描述视觉配方、构建指引与体检规则，消除 server 层的 B2B 硬编码。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './paths.mjs';
import { listLayoutRecipesWithCustom } from './template-recipes.mjs';

export const TEMPLATES_ROOT = join(ROOT, 'templates');
export const DEFAULT_FALLBACK_TEMPLATE = 'astro-site-starter';

/** 站点类型 ID -> 独立模板目录名显式映射 */
export const SITE_TYPE_TEMPLATE_MAP = {
  b2b: 'astro-site-starter',
  landing: 'astro-landing-starter',
  blog: 'astro-blog-starter',
  affiliate: 'astro-affiliate-starter',
  news: 'astro-news-starter',
  qa: 'astro-knowledge-starter',
  forum: 'astro-forum-starter',
  custom: 'astro-custom-starter',
};

function readJsonSafe(file, fallback = null) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/**
 * 读取指定模板目录（或站点目录）内的 template.manifest.json。
 * 对于未提供 manifest 的历史模板（如现有 B2B astro-site-starter），返回 null 并走 B2B 兼容兜底逻辑。
 */
export function readTemplateManifest(dirPath) {
  if (!dirPath) return null;
  const manifestPath = join(dirPath, 'template.manifest.json');
  const parsed = readJsonSafe(manifestPath, null);
  return parsed && typeof parsed === 'object' ? parsed : null;
}

/**
 * 按站点类型解析目标独立模板目录；若该类型独立模板尚未落地，则安全回退至 astro-site-starter。
 */
export function resolveTemplateForSiteType(siteTypeId = 'b2b') {
  const normalizedType = String(siteTypeId || 'b2b').trim() || 'b2b';
  const expectedDirName = SITE_TYPE_TEMPLATE_MAP[normalizedType] || DEFAULT_FALLBACK_TEMPLATE;
  const expectedPath = join(TEMPLATES_ROOT, expectedDirName);

  if (existsSync(join(expectedPath, 'package.json'))) {
    return {
      siteType: normalizedType,
      templateDirName: expectedDirName,
      templatePath: expectedPath,
      hasDedicatedTemplate: true,
      isFallback: false,
      manifest: readTemplateManifest(expectedPath),
    };
  }

  const fallbackPath = join(TEMPLATES_ROOT, DEFAULT_FALLBACK_TEMPLATE);
  return {
    siteType: normalizedType,
    templateDirName: DEFAULT_FALLBACK_TEMPLATE,
    templatePath: fallbackPath,
    hasDedicatedTemplate: false,
    isFallback: true,
    manifest: readTemplateManifest(fallbackPath),
  };
}

/**
 * 扫描 templates/* 下所有具备 template.manifest.json 的独立模板。
 */
export function listTemplateManifests() {
  if (!existsSync(TEMPLATES_ROOT)) return [];
  const entries = readdirSync(TEMPLATES_ROOT, { withFileTypes: true });
  const results = [];
  for (const ent of entries) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
    const full = join(TEMPLATES_ROOT, ent.name);
    const manifest = readTemplateManifest(full);
    if (manifest) {
      results.push({
        templateDirName: ent.name,
        templatePath: full,
        manifest,
      });
    }
  }
  return results;
}

/**
 * 聚合全部版式骨架卡片（行业配方 + layout-custom + 各独立站点模板自带配方）。
 */
export function getAllVisualRecipes() {
  const b2bRecipes = listLayoutRecipesWithCustom().map((r) => ({
    ...r,
    siteTypes: Array.isArray(r.siteTypes) && r.siteTypes.length > 0 ? r.siteTypes : ['b2b', 'custom'],
    defaultStylePackId: r.defaultStylePackId || 'custom',
  }));

  const extraRecipes = [];
  const seenIds = new Set(b2bRecipes.map((r) => r.id));

  for (const { manifest } of listTemplateManifests()) {
    const list = Array.isArray(manifest.visualRecipes) ? manifest.visualRecipes : [];
    for (const r of list) {
      if (!r?.id || seenIds.has(r.id)) continue;
      seenIds.add(r.id);
      extraRecipes.push({
        ...r,
        industries: Array.isArray(r.industries) ? r.industries : [],
        siteTypes:
          Array.isArray(r.siteTypes) && r.siteTypes.length > 0
            ? r.siteTypes
            : [manifest.siteType || 'custom'],
        defaultStylePackId: r.defaultStylePackId || 'custom',
      });
    }
  }

  return [...b2bRecipes, ...extraRecipes];
}

/**
 * 根据 ID 查找视觉参考配方（同时兼容 B2B 与非 B2B 独立模板配方）。
 */
export function findVisualRecipeById(recipeId) {
  if (!recipeId) return null;
  const all = getAllVisualRecipes();
  const normalized = recipeId === 'global-oem-catalog' ? 'hardware-architectural' : recipeId;
  return all.find((r) => r.id === normalized) || null;
}
