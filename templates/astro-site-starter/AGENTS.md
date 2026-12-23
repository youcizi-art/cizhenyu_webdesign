# AGENTS.md — astro-site-starter 平台冻结规范

本仓库是 **Deploy → Agent 建站** 的标准单站模板（**不走主题包**）。  
目标：行业 UI/内容可改；缓存、SEO/GEO、sitemap、集合契约等底座不可发明。

## 0. Content vs Skin（强制；与 light/full 正交）

| 层 | 路径 | 规则 |
| --- | --- | --- |
| **Content** | `seed/**`（本地）或 CMS（直连） | 业务文案/产品/文章/FAQ/首页叙事（`content_block`）只写这里 |
| **Skin** | `src/pages/**`、`src/components/**`、`src/styles/**` | 结构/视觉/短 UI chrome；经 `site-loader` 取数 |
| **Contract** | `collections.contract.ts` + `enabledModules` + `seed` + `seed.manifest.json` | 三元组同步 |

- **Pipeline 只管强度**：`light` = 小改、可不跑全套门禁；`full` = 交付门禁。**永不豁免**「业务数据进 seed/CMS」——轻量改 slogan 也进 seed，禁止写入 `.astro`/组件字面量。
- 改文案、字段、集合时读 `content-data-path` skill。
- **禁止**：页面 `import` seed；页面内 mock 数组当真源；只在 Astro props 发明字段。

## 1. 分层

| 层 | 路径 | Agent |
| --- | --- | --- |
| Platform | `src/core/**`、`src/middleware.ts`、`src/pages/robots.txt.ts`、`src/pages/sitemap.xml.ts`、`src/pages/llms.txt.ts`、`src/pages/api/revalidate.ts`、`src/pages/.well-known/**`、`src/data/contracts/**` | **禁止改语义**；扩展须先对齐 CMS 全局模型 |
| Data entry | `src/data/loaders/site-loader.ts` | 只经 `cmsFetchData` 映射契约字段；禁止页面直连杂乱 `fetch` |
| CMS client | `src/core/cms/client.ts` + `seed-transport.ts` | mock→本地 seed；cms→Service Binding 优先，`PUBLIC_CMS_API_BASE` 兜底 |
| Skin | `src/components/**`、`src/layouts/**`（须保留 `applyCacheHeaders`）、`src/pages/[locale]/**` 视觉、`src/styles/**` | 可按行业重构 |
| Content | `seed/**`（本地动态数据源，可 inject） | 可改；字段名 ∈ `collections.contract.ts` |
| Config | `src/data/site.config.json` + Deploy Pages env | 生产真源优先 env（见下） |

## 2. 字段与模型

- 真源：`cizhenyu_payload` → `sites/b2b/b2b-models.json`
- 前端契约：`src/data/contracts/collections.contract.ts`
- `reuseGlobalModel: true` → **禁止**新建平行 `{siteKey}_*` 业务模型顶替全局模型
- `_seo` / `_schema` / `_geo` 分组与字段名不可改；GEO 主字段为 `short_answer`
- 公司名称字段为 **`company_name`**（展示层可映射为 `name`）

## 3. 缓存与部署

- 公开 HTML 默认 **48h** 边缘缓存（最低 24h）；新鲜度靠 `/api/revalidate` + Zone Purge
- 禁止把常态 TTL 改成短过期冒充新鲜度
- Deploy 注入：`SITE_KEY`、`PUBLIC_SITE_URL`、`PUBLIC_CMS_*`、`CMS_TRANSPORT`、`REVALIDATE_SECRET`、`HTML_CACHE_EPOCH`、`CF_ZONE_ID`、`CF_API_TOKEN`、`PUBLIC_SITE_DISPLAY_NAME`、`PUBLIC_BRAND_*`、`PUBLIC_THEME`（DaisyUI 主题名，非主题包）

## 4. SEO / GEO / AI 爬虫（底座默认）

- 每页：canonical、hreflang、robots、OG/Twitter、JSON-LD
- 发现面：`/robots.txt`、`/sitemap.xml`、`/llms.txt`
- robots 默认：**允许 AI 搜索类**（如 OAI-SearchBot），**拒绝训练类**（如 GPTBot、Google-Extended）；可在 `site.config.json` → `aiCrawlers` 调整
- `.well-known/ard.json` / `ai-catalog.json` 未启用时必须真 404（勿回落 HTML）
- Cloudflare 控制台可再开 AI Crawl Control / Bot Preference Sync 做强制（与模板偏好一致）

## 5. 发布形态与升级（同一套站点）

- **一种站点，两种发布**：页面 / loader 只走 `cmsFetchData`；`seed/**` 是可 inject 快照，不是线上可访问库。
- **`publishMode=static`**：构建强制 mock（seed transport），`deployTarget=pages` 烤 HTML；改内容 → 改 seed → 再构建部署。
- **`publishMode=cms`**：bootstrap + inject → **强制 `workers_static_assets`**（SSR + 边缘长缓存 + `/api/revalidate`，对齐 cizhenyu_astro）；运行时读 CMS（Binding 优先）。
- **静态 → CMS**：同一 `siteKey` 再走 cms 发布即可（自动切 workers），**禁止**为静态另造第二套读法。

## 6. Agent 建站流程（建议）

1. 读本文件 + `content-data-path` + `docs/CACHE_STRATEGY.md` + 契约  
2. **先**写/改 `seed/**`（或 CMS），**再**改 Skin；`dataSource: mock` 时经同一 `cmsFetchData` 读出  
3. 先静态上线：`publishMode=static`；要后台时同站 `publishMode=cms`（建表 + inject + 切 `dataSource: cms`）  
4. 用 Deploy 的 CF/CMS 权限 build、deploy、清缓存、验收（`npm run accept:cache`）

## 7. 明确不要做

- 把业务文案硬编码进 `.astro` / 组件（含「先 light 贴页面以后再迁」）
- 拆掉 middleware HTML 缓存包装或删除 `CDN-Cache-Control`
- 发明不在 CMS/契约中的 SEO 字段名
- 把询盘密钥或 CF token 写进前端仓库  
- 用主题包目录 `src/ui/themes/*` 假设（本模板单站工程）
- 为静态站单独直读文件 / 线上 GET 原始 seed JSON 作为主数据路径（与 CMS 分叉）
