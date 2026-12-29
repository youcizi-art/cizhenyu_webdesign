# AGENTS.md — astro-site-starter 平台冻结规范

本仓库是 **Deploy → Agent 建站** 的标准单站模板（**不走主题包**）。  
目标：行业 UI/内容可改；缓存、SEO/GEO、sitemap、集合契约等底座不可发明。

**建站美学真源**：站点经 Studio materialize 后以 `site-build-blueprint`（Material → Composition → Floor）为准；本文件管**底座**（缓存/契约/发布）。口径摘要见仓库 `docs/AGENT_CANON.md`。

## 0. Content vs Skin（强制；与 light/full 正交）

| 层 | 路径 | 规则 |
| --- | --- | --- |
| **Content** | `seed/**`（本地）或 CMS（直连） | 业务文案/产品/文章/FAQ/首页叙事（`content_block`）只写这里 |
| **Skin** | `src/pages/**`、`src/components/**`、`src/styles/**` | 结构/视觉/短 UI chrome；经 `site-loader` 取数 |
| **Contract** | `collections.contract.ts` + `enabledModules` + `seed` + `seed.manifest.json` | 三元组同步 |

- **Pipeline 只管强度**：`light`/`auto` = 小改、不跑全套门禁、与原生 UI 同文透传；`full` = 用户显式交付门禁。stub/演示品牌债在**蓝图或显式 full**时处理，不绑架日常。**永不豁免**「业务数据进 seed/CMS」。
- 改文案、字段、集合时读 `content-data-path` skill。
- **禁止**：页面 `import` seed；页面内 mock 数组当真源；只在 Astro props 发明字段。
- **主题**：materialize 后 `theme: "brand"` + `brand-tokens.css`；勿改回 `corporate`/`nord` 等内置主题抢权。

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
- 失效粒度：`paths`（单条）/ `collections`（集合局部）/ `purge=chrome`；`purge=all` 全量。勿默认全站清
- TTL：`site.config.cache.revalidateSeconds`；Deploy 可注入 `HTML_CACHE_TTL_SECONDS`（workers 运行时优先）
- 禁止把常态 TTL 改成短过期冒充新鲜度
- Deploy 注入：`SITE_KEY`、`PUBLIC_SITE_URL`、`PUBLIC_CMS_*`、`CMS_TRANSPORT`、`REVALIDATE_SECRET`、`HTML_CACHE_EPOCH`、`HTML_CACHE_TTL_SECONDS`、`CF_ZONE_ID`、`CF_API_TOKEN`、`PUBLIC_SITE_DISPLAY_NAME`、`PUBLIC_BRAND_*`、`PUBLIC_THEME`（DaisyUI 主题名，非主题包）

## 4. SEO / GEO / AI 爬虫（底座默认）

- 每页：canonical、hreflang、robots、OG/Twitter、JSON-LD
- 发现面：`/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/llms-full.txt`
- robots 默认：**允许搜索与 AI 检索类**（含 Googlebot/Bingbot/Baiduspider/Bytespider/OAI-SearchBot/PerplexityBot 等），**拒绝纯训练类**（如 GPTBot、Google-Extended）；Bytespider 归检索侧，禁止当训练爬虫 Disallow；可在 `site.config.json` → `aiCrawlers` 调整
- Sitemap 每条 URL 须有 `lastmod`（无业务日期时用构建日兜底）
- JSON-LD：Organization/WebSite 带稳定 `@id`；列表页可出 ItemList
- `.well-known/ard.json` / `ai-catalog.json` 未启用时必须真 404（勿回落 HTML）
- Deploy 侧应对齐 AI Crawl Control / 放行检索爬虫（与模板偏好一致）；勿在边缘对检索 UA 返回 403/500

## 5. 发布形态与升级（同一套站点）

- **一种站点，两种发布**：页面 / loader 只走 `cmsFetchData`；`seed/**` 是可 inject 快照，不是线上可访问库。
- **`publishMode=static`**：mock 烤 HTML；展示站通常 `deployTarget=pages`（**forum/qa 类型仍 workers**）；改 seed 后重建部署。
- **`publishMode=cms`**：inject 后 `workers_static_assets`（SSR + `/api/revalidate`）；运行时读 CMS。
- **静态 → CMS**：同 `siteKey` 再 cms 发布即可；禁止另造第二套读法。

## 6. Agent 建站流程（建议）

1. **蓝图首建/续建**：读本文件 + `content-data-path` + `site-build-blueprint` + 契约；日常改站按需打开，勿每轮通读  
2. **先**写/改 `seed/**`（本地 mock），**再**改 Skin；经同一 `cmsFetchData` 读出；预览验收  
3. **到此为止**：首建 / 未明示上线时 **禁止** `deploy_publish_site` / `deploy_inject_seed`（static Pages 与 cms workers 都是线上）  
4. **仅当**用户明确要求上线，或 Studio「交付与上线」向导交接后：再按 `cms-crm-deploy-workflow` 发 `publishMode=static|cms`；light/auto 只发布，full 才门禁（见 Canon §4）

## 7. 会员登录态挂件

- 配置：`site.config.memberAuthWidget`（`enableMemberAuthWidget` 三源开关）；见仓库 `docs/AGENT_CANON.md` §6。
- 挂载点：`#cz-member-auth`（默认 header 左）；可挪到其他区域、可用 `#cz-member-auth` / `--cz-ma-*` 改皮。
- 开启时：隐藏本地 header「登录」stub；`/auth/login`、`/account` 走 `CzMember` / my，勿保留平行假表单作主路径。
- **禁止**：展示站直连 `/api/member/auth/me` 并假设 Cookie 可用；禁止改挂载点 id/class 名；禁止把 `user_session` 落到展示站。

## 8. 明确不要做

- 蓝图首建或日常改稿后**擅自**静态/CMS 部署上线
- 把业务文案硬编码进 `.astro` / 组件（含「先 light 贴页面以后再迁」）
- 拆掉 middleware HTML 缓存包装或删除 `CDN-Cache-Control`
- 发明不在 CMS/契约中的 SEO 字段名
- 把询盘密钥或 CF token 写进前端仓库  
- 用主题包目录 `src/ui/themes/*` 假设（本模板单站工程）
- 为静态站单独直读文件 / 线上 GET 原始 seed JSON 作为主数据路径（与 CMS 分叉）
- 在有 blueprint / `brand-tokens.css` 时把 `theme` 改回 DaisyUI 内置名抢权
- 自造展示站会员 Cookie 会话或平行登录态探测（须走官方 MemberAuthWidget）
