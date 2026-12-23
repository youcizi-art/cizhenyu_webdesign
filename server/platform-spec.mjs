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

## 0. Content vs Skin（强制红线）

| 层 | 路径 | 规则 |
| --- | --- | --- |
| **Content** | \`seed/**\`、\`seed/media/**\` | 全部业务文案、产品、文章、FAQ、首页叙事（\`content_block\`）只写这里 |
| **Skin** | \`src/pages/**\`、\`src/components/**\`、\`src/styles/**\` | 只负责结构/视觉/交互；经 \`src/data/loaders/site-loader.ts\` 取数 |
| **Contract** | \`src/data/contracts/collections.contract.ts\` + \`site.config.json\` \`enabledModules\` | 与 seed / \`seed.manifest.json\` **三元组必须同步** |

- **禁止**在 \`.astro\` 页面硬编码大段双语营销文案（短 UI 标签除外）。
- **内容模式（Studio 可切换）**：\`dataSource: "mock"\` = **本地**（读写 \`seed/**\`）；\`dataSource: "cms"\` = **直连线上**（读写 CMS）。写目标**跟随当前模式**；**默认禁止双写**；仅当用户明确要求「本地和线上都改」才双写。只在一侧存在的数据只改那一侧。本地↔线上完整对齐靠 **更新部署**（\`deploy_publish_site\` \`publishMode=cms\` + \`deployMode=update\`），不是每次编辑自动同步。
- **发布形态（与内容模式正交）**：\`publishMode=static|cms\` 决定 Deploy 怎么发，**不是**两套站点代码。页面 / loader **只走** \`cmsFetchData\`；\`seed/**\` 是可 inject 快照，**不是**线上可访问库。static = 构建强制 mock、内容烤进产物、只上传 dist；cms = bootstrap+inject 后读 CMS（Binding 优先）。静态→CMS：同一 \`siteKey\` 再走 cms 发布即可；**禁止**为静态另造第二套读法（直读文件 / 线上 GET 原始 seed JSON 作主路径）。
- **执行链路（pipeline）**：默认 **自动**——根据本回合用户提示词判定 \`full\`（完整）或 \`light\`（轻量）并先短声明再执行；专业用户可强制某一档。**light**：只改目标、完成即停、禁止习惯性全套门禁。**full** / 上线前：\`npx astro check\`、\`webdesign_audit_ui_quality\`（Floor 全过；\`includeRender\` 仅在确需渲染体检时）、\`webdesign_audit_seo_geo\`、\`webdesign_audit_cms_readiness\`。
- UI 门禁分档：**Floor**（不可豁免）/ **Reflex**（可记理由豁免）/ **Finish**（工艺加分，不挡上线）。详见 \`ui-ux-design-system\`。
- 蓝图 \`visualContract\`（字体角色、密度、圆角、动效、Hero 构图、imagery）驱动 Skin；**Hero-first**；禁止裂图路径。

## 1. 已注入项目的核心 Skills（按任务阶段查阅，勿每轮通读）
请在 \`.agents/skills/\`（或 \`.opencode/skill/\`）下按当前任务需要查阅：
1. **\`astro-frontend-design\`**：Tailwind v4 + DaisyUI v5、\`seed/\` 静态期数据与 loader 取数。
2. **\`ui-ux-design-system\`**：旗舰视觉节奏 + Floor/Reflex/Finish；**结构在 Astro，文案在 seed**（full / 大改视觉时）。
3. **\`seo-geo-optimization\`**：SeoHead、唯一 H1、JSON-LD、\`/llms.txt\`、\`GeoAnswer\`、48h 边缘缓存（改路由/大改页面/上线前）。
4. **\`cms-crm-deploy-workflow\`**：三层字段铁律、建表、\`deploy_inject_seed\`、边缘部署（对接 CMS/上线时）。

## 2. 推荐对话协作流
1. **本地模式建站/改稿**：\`dataSource: "mock"\`。先写齐 \`seed/*.json\`（含 \`content_block\`），再按 \`visualContract\` 改 Skin（Hero-first）。局部微调走 light；完整构建或上线前再用 audit 自检。
2. **对接 CMS / 直连线上**：校验契约 → 建表 → 灌 seed（或 Studio「CMS 部署」\`publishMode=cms\`）→ 可切到 \`dataSource: cms\` 做线上小改（cmsmcp）。CRM 挂件可写 \`customHeadScript\`。已静态上线的站用同一 \`siteKey\` 再发 cms 即可升级，勿重写读数路径。
3. **同步与上线**：本地草稿推线上用 **更新部署**（\`publishMode=cms\` + \`deployMode=update\`）；纯展示可先 \`publishMode=static\`。\`deploy_publish_site\` / Studio 发布。展示站默认 Pages；社区站默认 Workers Static Assets（与是否接 CMS 正交）。
`;
}
