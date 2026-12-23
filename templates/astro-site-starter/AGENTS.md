# AGENTS.md — astro-site-starter 平台冻结规范

本仓库是 **Deploy → Agent 建站** 的标准单站模板（**不走主题包**）。  
目标：行业 UI/内容可改；缓存、SEO/GEO、sitemap、集合契约等底座不可发明。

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

## 5. Agent 建站流程（建议）

1. 读本文件 + `docs/CACHE_STRATEGY.md` + 契约  
2. 改 Skin + `seed/**`（本地数据源；`dataSource: mock` 时经同一 `cmsFetchData` 读出）  
3. 上线：Deploy 建模型/集合 + `seed_inject` 灌实例 → `dataSource: cms`（同账户优先 Service Binding）  
4. 用 Deploy 的 CF/CMS 权限 build、deploy、清缓存、验收（`npm run accept:cache`）

## 6. 明确不要做

- 拆掉 middleware HTML 缓存包装或删除 `CDN-Cache-Control`
- 发明不在 CMS/契约中的 SEO 字段名
- 把询盘密钥或 CF token 写进前端仓库  
- 用主题包目录 `src/ui/themes/*` 假设（本模板单站工程）
