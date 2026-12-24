/**
 * cizhenyu_payload 三层字段合规校验器与单站 AGENTS.md 生成器。
 */

export const SYSTEM_RESERVED_COLUMNS = [
  'id',
  'locale',
  'language_group_key',
  'created_at',
  'updated_at',
  'created_by',
  'updated_by',
];

/** 与 cizhenyu_payload MODEL_FIELD_TYPES 对齐（无 file/boolean/date/relation 别名） */
export const ALLOWED_CMS_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'richtext',
  'image',
  'media',
  'json',
  'relation_single',
  'relation_multi',
  'reference',
  'multi_image',
  'multi_file',
  'radio',
  'select',
  'multi_select',
  'checkbox',
];

export const GLOBAL_SHARED_MODELS = [
  'company_info',
  'b2b_product',
  'product_category',
  'product_spec_template',
  'article',
  'case_study',
  'industry',
  'faq',
  'page',
  'content_block',
  'content_category',
  'resource',
  'nav_menu',
  'nav_menu_item',
  'b2b_inquiry',
  'online_message',
  'entity',
  'taxonomy',
  'translation_fields',
];

/**
 * 校验站点的 CMS 集合与字段契约是否 100% 符合 cizhenyu_payload 三层字段与命名空间规范。
 */
export function validateCmsContract(siteKey, collections = []) {
  const slugRe = /^[a-z][a-z0-9_]{1,62}$/;
  const ns = String(siteKey || '').trim().toLowerCase().replace(/-/g, '_');
  const errors = [];
  const warnings = [];
  const normalizedCollections = [];

  if (!slugRe.test(ns)) {
    errors.push(`站点 CMS 命名空间 "${ns}" 不符合小写字母/数字/下划线规则`);
  }
  if (!Array.isArray(collections) || collections.length === 0) {
    errors.push('未检测到任何集合契约定义（请检查 src/data/contracts/collections.contract.ts）');
    return { valid: false, namespace: ns, errors, warnings, collections: [] };
  }

  const seenCollectionSlugs = new Set();

  for (const col of collections) {
    const logical = String(col.logical || '')
      .trim()
      .toLowerCase()
      .replace(/-/g, '_');
    if (!logical || !slugRe.test(logical)) {
      errors.push(`逻辑集合名不合法: "${col.logical}"`);
      continue;
    }
    const fullSlug = `${ns}_${logical}`;
    if (seenCollectionSlugs.has(fullSlug)) {
      errors.push(`集合 slug 重复: "${fullSlug}"`);
    }
    seenCollectionSlugs.add(fullSlug);

    let modelSlug = String(col.modelSlug || logical).trim().toLowerCase().replace(/-/g, '_');
    const isShared = GLOBAL_SHARED_MODELS.includes(modelSlug);
    if (!isShared && !modelSlug.startsWith(`${ns}_`)) {
      warnings.push(
        `集合 "${fullSlug}" 使用了非标准全局模型 "${modelSlug}"，建议命名为 "${ns}_${modelSlug}" 以防跨站模型冲突`
      );
      modelSlug = `${ns}_${modelSlug}`;
    }

    const allowedApiModes = new Set(['public_read', 'submit_only', 'member_write', 'member_read']);
    const apiMode = allowedApiModes.has(col.apiMode) ? col.apiMode : 'public_read';
    const fields = Array.isArray(col.fields) ? col.fields : [];
    const seenFields = new Set();

    for (const f of fields) {
      const fname = String(f.name || '').trim();
      const ftype = String(f.type || '').trim();
      if (!fname || !slugRe.test(fname)) {
        errors.push(`[${fullSlug}] 字段名 "${fname}" 不合法（须为小写 snake_case）`);
        continue;
      }
      if (SYSTEM_RESERVED_COLUMNS.includes(fname)) {
        errors.push(`[${fullSlug}] 字段 "${fname}" 与 CMS 系统表列保留字冲突，禁止写入模型 fields`);
      }
      if (seenFields.has(fname)) {
        errors.push(`[${fullSlug}] 字段 "${fname}" 重复定义`);
      }
      seenFields.add(fname);

      if (!ALLOWED_CMS_FIELD_TYPES.includes(ftype)) {
        errors.push(`[${fullSlug}.${fname}] 字段类型 "${ftype}" 不在 cizhenyu_payload 支持范围内`);
      }
      if (fname === 'status' && apiMode === 'submit_only') {
        errors.push(`[${fullSlug}] 表单提交集合禁止包含 status 保留字段`);
      }
      if (fname === 'status' && ftype !== 'select') {
        errors.push(`[${fullSlug}.status] 保留字段 status 类型必须为 select`);
      }
      if (fname === 'sort_order' && ftype !== 'number') {
        errors.push(`[${fullSlug}.sort_order] 保留字段 sort_order 类型必须为 number`);
      }
    }

    const groupSub = String(col.groupSubPath || 'content').replace(/^\/+|\/+$/g, '');
    normalizedCollections.push({
      logical,
      name: String(col.name || logical),
      slug: fullSlug,
      modelSlug,
      reuseGlobalModel: isShared,
      groupPath: `${ns}/${groupSub}`,
      presentationMode: col.presentationMode === 'single_form' ? 'single_form' : 'list',
      apiMode,
      fields,
    });
  }

  return {
    valid: errors.length === 0,
    namespace: ns,
    errors,
    warnings,
    collections: normalizedCollections,
  };
}

export function generateSiteAgentsMd(siteKey, displayName) {
  const ns = siteKey.replace(/-/g, '_');
  return `# ${displayName || siteKey} — 站点入口

本工作区由 **磁帧鱼 WebDesign Studio** 初始化（\`${siteKey}\` / CMS ns \`${ns}_*\`）。

**真源（勿另造第二套）**
- 口径摘要：\`docs/AGENT_CANON.md\`
- 缓存：\`docs/CACHE_STRATEGY.md\`（\`paths\`/\`collections\` 局部；\`purge=all\` 全量）
- 美学：\`.agents/skills/site-build-blueprint/SKILL.md\`（Material → Composition → Floor）
- 数据：\`.agents/skills/content-data-path/SKILL.md\`
- 上线（**仅用户明示或交付向导后**）：\`.agents/skills/cms-crm-deploy-workflow/SKILL.md\`

## 硬规则（摘要）

| 层 | 规则 |
| --- | --- |
| **Content** | 业务文案/实体只写 \`seed/**\` 或 CMS |
| **Skin** | \`src/pages|components|styles\`；经 \`site-loader\` / \`cmsFetchData\` |
| **Contract** | \`collections.contract.ts\` ↔ \`enabledModules\` ↔ seed(+manifest) |

- light **不豁免** Content 落点；日常 auto/light **不**因 stub 债自动升 full（债在蓝图或用户显式 full 时处理）。
- **未启用**模块可保留 stub-kill；启用后必须真路由。
- 禁改：\`src/core/**\`、middleware 缓存、robots/sitemap/llms、revalidate、契约字段语义。
- 主题：\`data-theme="brand"\` + \`brand-tokens.css\`；勿改回内置主题抢权。
- **上线闸**：首建/本地构建 **禁止** \`deploy_publish_site\` / \`deploy_inject_seed\`（static 也是线上）。须用户明确上线或向导交接。见 \`docs/AGENT_CANON.md\` §4。
- **Studio 派发**：蓝图构建才长编译；日常与原生 UI 同文透传；Agent 部署继承 light/auto/full（go-live ≠ full）。

## 协作流

1. 先 seed，再 Skin；**蓝图首建/续建**用编译提示 +（需要时）audit；**然后停下**（本地预览）。
2. 蓝图后日常改站：短指令透传；细节按需打开 skills，勿每轮通读。
3. 用户要求上线：优先 API 一键部署；Agent handoff 时 light/auto 只发布，full 才门禁。
`;
}
