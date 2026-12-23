# 边缘 HTML 缓存策略（对齐 cizhenyu_astro）

> 目标：Cloudflare 免费架构下支撑 **日 UV ≥ 15000**。  
> 原则：**公开页长缓存落在边缘；CMS 变更时精准失效；MISS 时按 URL SSR（调 CMS），不把 UV 压力堆在算力上。**
>
> **发布形态 vs 产物目标（正交）：**
> - `publishMode=static`：构建期 `cmsFetchData`→seed transport，内容烤进产物；只上传 dist；`seed/**` 不是线上库。
> - `publishMode=cms` + **`deployTarget=pages`（B2B/展示站默认）**：构建期拉 CMS，HTML **烤进**产物。改 CMS 后须 **重建+再部署**；不登记 FrontendSite webhook；`/api/revalidate` 在静态产物上不可用。
> - `publishMode=cms` + **`deployTarget=workers_static_assets`**：运行时 SSR + 真 `/api/revalidate`；CMS FrontendSite 可 webhook 失效缓存。
> - `deployTarget` 跟站点类型走（展示=pages / 论坛问答=workers），与是否接 CMS 正交。
> 禁止为静态另造第二套读法（直读文件 / 线上 GET 原始 seed JSON）。

## 正确链路（仅 workers 运行时）

```text
访客 → Cloudflare 边缘
  ├─ HIT（默认 48h）→ 直接返回 HTML（不进 Function）
  └─ MISS → 运行时 SSR（调 CMS API）→ 写回边缘长缓存
       └─ Worker Cache API 仅作同 colo 回落

编辑保存 → POST /api/revalidate（no-store）
  → Zone Purge + 清 Worker 回落缓存（HTML_CACHE_EPOCH 世代键）
  → 下一位访客对该路径 MISS → SSR → 再写入 48h
```

## 展示站 pages（static 或 cms 烤内容）

```text
改 seed 或 CMS → deploy_publish_site 重建 → 上传新 dist
  ├─ dist/_headers：公开 HTML 48h；/api/* no-store（构建脚本写入）
  ├─ 每次部署 bump HTML_CACHE_EPOCH（WebDesign → Deploy env 注入）
  └─ 自定义域：Zone Cache Rules（Deploy ensureHtmlCacheRules / 桥 /v1/cf/ensure-cache-rules）
边缘 HIT 不依赖 middleware（pages 静态无 middleware）
```

## 前端职责

1. TTL：`site.config.json` → `cache.revalidateSeconds`，默认 **172800（48h）**，最低 **86400（24h）**
2. 响应头：`Cache-Control: public, s-maxage=…, stale-while-revalidate=…` + `CDN-Cache-Control` + `Cache-Tag`  
   - **workers**：`BaseLayout` → `applyCacheHeaders`  
   - **pages**：构建写入 `dist/_headers`（同上语义）
3. `POST /api/revalidate`：校验 secret；支持 `collections` / `paths` / `purge=all|chrome`（**仅 workers**）
4. 验收：`npm run accept:cache`（`ACCEPT_CACHE_MODE=pages|workers|auto`）  
   看 **`cf-cache-status: HIT`**；仅有 `X-HTML-Cache: HIT` 而 Function 仍涨 = 只命中 Worker 回落

## 部署侧 Cache Rules（自定义域必需）

自定义域绑定时应由 **Deploy**（或 WebDesign 部署后桥调用）幂等写入：

| description | 作用 |
| --- | --- |
| `cizhenyu-deploy:api:{host}` | `/api/*` → 不缓存 |
| `cizhenyu-deploy:html:{host}` | 公开 GET → 边缘 48h |

`*.pages.dev` / `*.workers.dev` 跳过 Zone Rules，依赖 `_headers` / 运行时响应头。

生产需写入项目环境变量：`CF_ZONE_ID`、`CF_API_TOKEN`、`REVALIDATE_SECRET`、**`HTML_CACHE_EPOCH`（每次部署递增）**。

WebDesign 部署 payload 会带：`htmlCacheEpoch`、`ensureHtmlCacheRules: true`、`env.HTML_CACHE_EPOCH`（见仓库 `docs/DEPLOY_CACHE_BRIDGE.md`）。

## AI 爬虫偏好（与 SEO/GEO 联动）

模板 `/robots.txt` 默认：

- Allow：常规搜索 + AI **搜索/引用**（如 `OAI-SearchBot`）
- Disallow：AI **训练**（如 `GPTBot`、`Google-Extended`）

可在 `site.config.json` → `aiCrawlers` 调整。Cloudflare 建议同步开启 AI Crawl Control（Training=Disallow）+ Bot Preference Sync。

平台冻结规范见仓库根目录 `AGENTS.md`。

## 本地验收

```bash
# workers
ACCEPT_CACHE_MODE=workers SITE_BASE=https://www.example.com REVALIDATE_SECRET=... npm run accept:cache

# pages（不强制 POST revalidate）
ACCEPT_CACHE_MODE=pages SITE_BASE=https://www.example.com npm run accept:cache
```
