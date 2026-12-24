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
  return `# ${displayName || siteKey} — Astro v7 单站开发与全链路交付指南

本工作区是由 **磁帧鱼 WebDesign Studio** 初始化的独立 **Astro v7 (\`^7.4.12\`) + Tailwind CSS v4 + DaisyUI v5 + Lucide 图标 + \`@astrojs/cloudflare\` v14** 前端站点工程（站点目录标识：\`${siteKey}\`，CMS 集合命名空间：\`${ns}_*\`）。

口径真源摘要：工作室 根或 Studio 仓库 \`docs/AGENT_CANON.md\`（若已同步）；美学以站点内 \`site-build-blueprint\` 为准。

## 0. Content vs Skin（强制红线）

| 层 | 路径 | 规则 |
| --- | --- | --- |
| **Content** | \`seed/**\`、\`seed/media/**\`（本地）或 CMS（直连） | 全部业务文案、产品、文章、FAQ、首页叙事（\`content_block\`）只写这里 |
| **Skin** | \`src/pages/**\`、\`src/components/**\`、\`src/styles/**\` | 只负责结构/视觉/交互；经 \`src/data/loaders/site-loader.ts\` 取数 |
| **Contract** | \`src/data/contracts/collections.contract.ts\` + \`site.config.json\` \`enabledModules\` | 与 seed / \`seed.manifest.json\` **三元组必须同步** |

### 0.1 数据落点 ⊥ 执行链路（勿混为一谈）

- **数据规范（永恒）**：凡增删改业务数据 → 按内容模式写入 \`seed/**\` 或 CMS；页面/组件只绑 loader 字段。**与 light/full 无关**——轻量改一句 slogan 也进 seed/CMS。
- **Pipeline（只管强度）**：\`light\` = 小改、完成即停、**不**跑全套门禁、**不**强制全站 seed 深度；\`full\` / 上线前 = 交付门禁。仍有 stub/演示品牌/title-only/stub-kill 时 **auto 必须 full**。
- 改文案/集合时读 \`.agents/skills/content-data-path/SKILL.md\`。

### 0.2 操作要点

- **改模型/字段/集合**：同步 \`collections.contract.ts\` + \`enabledModules\` + \`seed/{logical}.json\` + \`seed.manifest.json\`；\`webdesign_validate_cms_contract\`。
- **改内容**：本地 → \`seed/**\`；直连 → CMS；默认禁止双写。导航 → \`nav_menu_item\`。
- **改 Skin**：结构/节奏/token/短 UI chrome；可见业务句必须来自 loader。
- **禁止**：\`import seed\`；页面内 mock 数组当真源；把用户长文案贴进 \`.astro\`/TSX。

### 0.3 模式与发布（正交）

- **内容模式**：\`dataSource: "mock"\` ↔ \`cms\`；默认禁止双写。完整对齐靠 **更新部署**。
- **发布形态**：\`publishMode=static|cms\` 只决定 Deploy 怎么发。页面只走 \`cmsFetchData\`。展示站 static 通常 \`pages\`；cms → \`workers_static_assets\`。**forum/qa 在 static 下仍为 workers**。
- **Pipeline**：full / 上线前跑 \`npx astro check\`、\`webdesign_audit_ui_quality\`、\`webdesign_audit_seo_geo\`、\`webdesign_audit_cms_readiness\`。
- **美学权威**：有 \`site-build-blueprint\` 时 **Material → Composition → Floor** 为唯一美学 brief；\`ui-ux-design-system\` / \`modern-layout-archetypes\` 仅 Floor 失败或无 blueprint 时 clarifier。门禁分层定义见 \`ui-ux-design-system\`。主题：\`data-theme="brand"\` + \`brand-tokens.css\`，勿改回内置 DaisyUI 主题名抢权。

## 1. 已注入项目的核心 Skills（按任务阶段查阅，勿每轮通读）
1. **\`site-build-blueprint\`**（若存在）：Material / Composition / Floor — **美学真源**。
2. **\`content-data-path\`**：业务数据落点（改文案或集合时必读）。
3. **\`astro-frontend-design\`**：Tailwind / DaisyUI / loader 与 Skin（有 blueprint 时服从 brand tokens）。
4. **\`ui-ux-design-system\`**：Floor/Reflex/Finish 门禁 clarifier（非第二份首轮 brief）。
5. **\`seo-geo-optimization\`**：SeoHead、JSON-LD、\`/llms.txt\`、边缘缓存。
6. **\`cms-crm-deploy-workflow\`**：建表、inject、边缘部署。

## 2. 推荐对话协作流
1. **本地建站/改稿**：先 seed（含 \`content_block\`），再 Skin。局部 light（数据仍进 seed）；有 stub 债或首建 → full + audit。
2. **对接 CMS**：校验契约 → 建表 → 灌 seed → 可切 \`dataSource: cms\`。同 \`siteKey\` cms 升级，勿重写读数路径。
3. **上线**：\`publishMode=cms\` + \`deployMode=update\`；纯展示可先 \`publishMode=static\`（forum/qa 仍 workers）。
`;
}
