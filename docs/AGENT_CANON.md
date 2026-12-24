# Agent Canon（真源摘要）

多处 skills / Floor / AGENTS 只保留一行链接指向本文，避免口径漂移。细节仍以各 skill 正文为准。

## 1. Content vs Skin ⊥ light/full

| 概念 | 管什么 |
| --- | --- |
| **Content vs Skin** | 业务文案/实体只写 `seed/**`（本地）或 CMS（直连）；页面经 `site-loader` / `cmsFetchData` 绑定。永不写入 `.astro`/组件长文案。 |
| **light / full** | 本回合改动面与是否跑全套交付门禁。 |

- light **不豁免** Content 落点：改一句 slogan 也进 seed/CMS。
- light **不强制** 全站 seed 深度或 `webdesign_audit_cms_readiness`。
- 若仍有 Replace-stub / 演示品牌 / title-only / 启用模块 stub-kill 详情路由 → **auto 必须选 full**；forced light 应提示升级 full。

## 2. 美学权威

有 `site-build-blueprint`（Material → Composition → Floor）时：

1. **Material**：`brand-tokens.css` + `data-theme="brand"`（勿改回 `corporate`/`nord` 等内置主题抢权）。
2. **Composition + Floor**：唯一美学 brief。
3. `ui-ux-design-system` / `modern-layout-archetypes`：**仅** Floor 失败或无 blueprint 时作 clarifier，不作第二份首轮 brief。

无 blueprint 的裸模板：可用 DaisyUI 内置主题做本地预览；一经 materialize，以 `theme:"brand"` 为准。

## 3. 交付门禁（仅 full / 上线前）

1. `npx astro check`
2. `webdesign_audit_ui_quality`（有预览时 `includeRender=true`；Floor 失败 ≤2 轮修复）
3. `webdesign_audit_seo_geo`
4. `webdesign_audit_cms_readiness`

## 4. 发布形态与缓存

- **上线闸（强制）**：蓝图首建 / 本地预览构建 **不是**上线。未获用户明确「上线 / 部署 / 发布 / 交付上线」或 Studio「交付与上线」向导交接前，**禁止**调用 `deploy_publish_site` / `deploy_inject_seed`（含 `publishMode=static`——静态 Pages 也是线上）。`confirm:true` 不能代替用户上线意图。
- 首建终点：本地 `seed/**` + Skin + 预览 +（full 时）门禁；然后停下，等用户决定是否上线。
- `publishMode=static|cms` 决定 Deploy 怎么发；页面读数始终 `cmsFetchData`。
- 展示站 static → 通常 `deployTarget=pages`；cms → `workers_static_assets`。
- **例外**：`forum` / `qa` 类型在 static 下仍为 `workers_static_assets`（类型默认）。
- CMS 改稿失效：`/api/revalidate` 用 `paths` / `collections` / `purge=chrome` **局部**更新；`purge=all` 仅全量。详见 `docs/CACHE_STRATEGY.md`。

## 5. 导航与 stub

- 运行时导航只读 `seed/nav_menu_item.json`（materialize 会按启用模块补齐；裸 clone 仅 Home 不算交付态）。
- **未启用**模块允许 stub-kill（`getStaticPaths(){ return [] }` + 回首页）；**启用**后必须真路由，禁止继续 stub-kill。
- 联盟外链：`rel="sponsored nofollow noopener"`（可再带 `noreferrer`）。
