---
name: cms-crm-deploy-workflow
description: 前后台数据对接、CMS 集合字段约束、CRM 挂载、Deploy Seed 数据注入与 Cloudflare 边缘部署全流程规范。当用户要求对接后台、导入数据或发布上线时使用。
---

# CMS / CRM 对接、Seed 注入与边缘上线工作流

当用户在对话中对静态站点满意，要求对接后台 CMS、配置 CRM 或部署上线时，请严格按以下规范调用已注入的 **`cmsmcp`**、**`crmmcp`** 与 **`webdesign`（含 `deploy_*`）** MCP 工具完成闭环。

## 0. 内容模式（local / live）

业务数据落点细则（与 light/full 正交）见 **`content-data-path`**：改文案/集合永远写 seed 或 CMS，禁止写入页面字面量。

Studio 顶栏可切换，也可用 **`webdesign_set_content_mode`**（`mode: local|live`）：

| 模式 | `dataSource` | Agent 写内容 | 预览读（同一 `cmsFetchData`） |
| --- | --- | --- | --- |
| **local** | `mock` | 只改 `seed/**`（默认） | 本地 seed transport（/api/p 同构） |
| **live** | `cms` | 只改线上 CMS / cmsmcp（默认） | 优先 CF Service Binding；`PUBLIC_CMS_API_BASE` 公网兜底 |

- **默认禁止双写**；仅当用户明确要求「本地和线上都改」时才两侧都改。
- 数据只在一侧存在 → 只改那一侧，并说明。
- **完整同步**（seed + 媒体 → CMS → 边缘）= **`deploy_publish_site`**（`publishMode=cms`，`deployMode=update`），不是每次编辑自动同步。


## 0.1 发布形态（static / cms）——同一套站点，两种发布

**原则**：页面 / loader 只走 `cmsFetchData`；`seed/**` 永远是可 inject 快照，**不是**线上可访问库。静态与 CMS 只是 Deploy `publishMode`，不是两套站点代码。

| publishMode | 构建读数 | Deploy 做什么 | 线上改内容 |
| --- | --- | --- | --- |
| **static** | 强制 PUBLIC_DATA_SOURCE=mock（seed transport），内容烤进产物 | 只上传 dist，不 inject、不登记 FrontendSite | 改 seed 后**重新构建部署** |
| **cms** | bootstrap+灌 seed 后 PUBLIC_DATA_SOURCE=cms（Binding 优先 / api 兜底） | inject + 上传 dist + 对接 CMS | 改 CMS（+缓存失效） |

**静态 → CMS 升级**（同一 siteKey，不重写页面）：
1. seed / 契约已定稿；
2. deploy_publish_site（publishMode=cms）：建模型集合 + inject + 再构建；
3. 切 dataSource: cms / Studio 直连；
4. **禁止**为静态另造第二套读法（直读文件、线上 GET 原始 seed JSON 主路径等）。

**缓存：** 展示站默认 `deployTarget=pages` → 内容烤进产物，改 CMS/seed 后须重建部署；FrontendSite `/api/revalidate` webhook **仅** `workers_static_assets` 登记。pages 上不要期望「后台一改就清缓存出新页」。

## 1. 先查 Deploy 环境上下文
首先调用 `deploy_get_context`：
- 检查 `cms.loggedIn` 与 `cms.origin`（若未登录，提示用户在 Deploy 中登录目标 CMS）；
- 检查 `crm.loggedIn` 与 `crm.origin`（若需对接 CRM）；
- 检查 `cf.authorized` 与 `cf.zones`（获取可用的 Cloudflare 自定义域名后缀）。

## 2. `cizhenyu_payload` 三层字段铁律与集合建模
在修改集合或建表前，必须同步维护 `src/data/contracts/collections.contract.ts` 并调用 **`webdesign_validate_cms_contract`** 校验通过：
- **命名空间隔离**：设 `ns = siteKey.replace(/-/g, '_')`。所有集合 `slug` 必须为 `{ns}_{logical}`（例如 `acme_product`、`acme_company_info`、`acme_inquiry`），导航分组统一挂在 `{ns}/settings|products|content|business` 下。
- **优先复用全局共享模型**：标准模型（`company_info`、`b2b_product`、`product_category`、`article`、`case_study`、`industry`、`faq`、`page`、`content_block`、`nav_menu`、`b2b_inquiry`、`online_message`）直接复用，**严禁修改已有全局共享模型字段**。若确需新增自定义模型，`modelSlug` 必须以 `{ns}_` 开头（如 `acme_timeline`）。
- **三层字段禁忌**：
  1. **严禁定义系统表列名**：`id`, `locale`, `language_group_key`, `created_at`, `updated_at`, `created_by`, `updated_by`。
  2. **保留能力字段锁定**：公开读取列表集合（`apiMode: "public_read"`）使用 `status`（`select`: `draft`/`published`）与 `sort_order`（`number`）；匿名提交表单集合（`apiMode: "submit_only"`，如 `{ns}_inquiry`）**严禁包含 `status` 字段**。
  3. **合法字段类型**（与 CMS `MODEL_FIELD_TYPES` 一致）：仅限 `text`, `textarea`, `number`, `richtext`, `image`, `media`, `json`, `relation_single`, `relation_multi`, `reference`, `multi_image`, `multi_file`, `radio`, `select`, `multi_select`, `checkbox`。勿使用已废弃别名 `file` / `boolean` / `date` / `relation`。

### 调用 `cmsmcp` 幂等建表顺序（向用户确认后传 `confirm: true`）
1. `cms_nav_group_ensure`：创建 `{ns}` 及其子分组（`settings`、`products`、`content`、`business`）。
2. `cms_models_ensure`：仅在存在 `{ns}_*` 自定义新模型时调用（会自动跳过已存在的全局模型）。
3. `cms_collections_ensure`：按契约创建全部 `{ns}_{logical}` 集合并自动设置 `public_read` 或 `submit_only` 公开策略。

## 3. 一键调用 Deploy 灌入 `seed/` 多语种初始数据与媒体
集合创建完成后，无需手写逐条插入脚本：

> 部署链路会在 bootstrap/inject 前自动 `reconcileCollectionsWithSeed`：把 `seed/*.json` 有、契约没有的集合（如 Agent 自建的 `ui_strings`）补进建表清单并写回 `collections.contract.ts`，避免 Deploy「缺失集合」阻断。

1. 确认站点根目录 `seed/seed.manifest.json` 的 `locales` 与 `seedOrder` 完整包含了所有 `seed/*.json` 文件（注意展示类条目需含 `"status": "published"`，图片可放 `seed/media/` 并在 JSON 中引用相对路径）。
2. 调用 **`deploy_inject_seed`**（传 `siteKey` 与 `confirm: true`）：Deploy 原生引擎会自动将 `seed/media/*` 上传至 CMS R2 存储、将 `b2b_*` 重写为 `{ns}_*`、解析 `__BY_SLUG__` 关联并幂等批量写入全部语种数据！
3. 注入成功后站点会切到直连模式（`dataSource: "cms"`）；也可用 `webdesign_set_content_mode`（`mode: live`）或 Studio 顶栏切换。本地改稿请切回 `local`。确保 loader 路径对齐 `/api/p/data/{ns}/{subGroup}/{ns}_{logical}`。

## 4. 留资表单与 CRM 对接（按用户决策二选一或组合）
- **方案 A（默认内置，零外部依赖）**：使用 CMS 原生 `{ns}_inquiry` 集合，前端 `InquiryForm.astro` 通过 `/api/inquiry` 提交至 `/api/p/submit/{ns}/business/{ns}_inquiry`。
- **方案 B（挂载 CRM 在线客服/线索组件）**：`enableCrmWidget` 为**唯一开关**（同转化 Dock），三处同源——蓝图、预览「部件开关」、部署页。任意阶段勾选都会 rematerialize `site.config.crmWidget`；**不得覆盖已定稿的 `seed/nav_menu*`**（物化只追加缺失模块导航项）；`CrmChatWidget.astro` 按 `enabled`+`origin` 注入官方三段脚本；关闭则不输出、不登记域名。
  - **部署期登记**：仅当挂件已启用时出现「新建监测站 / 追加到已有站 / 跳过」；上线成功后用最终 hostname 调 CRM `/api/admin/sites`（失败不回滚 CF，可 `POST .../crm-register` 重试）。Agent 用 `crm_site_create` / `crm_site_domain_add`（`confirm:true`）。
  - 日常客户查询与跟进继续用 `crmmcp` 客户/跟进工具。

## 5. 一键构建并发布到 Cloudflare 边缘网络
1. 上线发布前（完整交付）执行 `npx astro check` 与 `webdesign_audit_seo_geo` 确保零错误；勿把该仪式套用到无关的轻量改站回合。
2. 向用户确认目标域名（可留空使用默认 `*.workers.dev`，或选用 `cf.zones` 下的自定义子域名如 `www.example.com`）。
3. 调用 **`deploy_publish_site`**（传 `siteKey`、`domain`、`confirm: true`，CMS 模式）：**展示站仍用 `pages`**（构建期注入 `PUBLIC_CMS_API_BASE` 拉 CMS 定稿）；仅论坛/问答等类型用 `workers_static_assets`。Deploy 上传后配置 `SITE_KEY` / `PUBLIC_CMS_API_BASE`、绑定域名并登记 `FrontendSite`。纯静态上线走 `publishMode=static`（构建期经同一 `cmsFetchData` 读 seed，内容烤进产物；不接 CMS，后续同一 `siteKey` 可切 `publishMode=cms` 升级）。
