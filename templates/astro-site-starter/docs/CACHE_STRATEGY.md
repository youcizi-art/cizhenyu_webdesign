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
  → Zone Purge + 清 Worker 回落缓存
  → 下一位访客对该路径 MISS → SSR → 再写入 48h
```

## 展示站 pages（static 或 cms 烤内容）

```text
改 seed 或 CMS → deploy_publish_site 重建 → 上传新 dist
边缘靠 Cache Rules / 响应头（若 Deploy 配置）；无运行时 revalidate
```

## 前端职责

1. TTL：`site.config.json` → `cache.revalidateSeconds`，默认 **172800（48h）**，最低 **86400（24h）**
2. 响应头：`Cache-Control: public, s-maxage=…, stale-while-revalidate=…` + `CDN-Cache-Control` + `Cache-Tag`
3. `POST /api/revalidate`：校验 secret；支持 `collections` / `paths` / `purge=all|chrome`
4. 验收看 **`cf-cache-status: HIT`**，且 Pages Function 调用 ≪ PV  
   仅有 `X-HTML-Cache: HIT` 而 Function 仍涨 = 只命中 Worker 回落，边缘未达标

## 部署侧 Cache Rules（必需）

自定义域绑定时应由部署工具写入：

| description | 作用 |
| --- | --- |
| `cizhenyu-deploy:api:{host}` | `/api/*` → 不缓存 |
| `cizhenyu-deploy:html:{host}` | 公开 GET → 边缘 48h |

`*.pages.dev` 跳过 Zone Rules，依赖响应头 + Worker 回落。

生产需写入 Pages：`CF_ZONE_ID`、`CF_API_TOKEN`、`REVALIDATE_SECRET`。

## AI 爬虫偏好（与 SEO/GEO 联动）

模板 `/robots.txt` 默认：

- Allow：常规搜索 + AI **搜索/引用**（如 `OAI-SearchBot`）
- Disallow：AI **训练**（如 `GPTBot`、`Google-Extended`）

可在 `site.config.json` → `aiCrawlers` 调整。Cloudflare 建议同步开启 AI Crawl Control（Training=Disallow）+ Bot Preference Sync。

平台冻结规范见仓库根目录 `AGENTS.md`。

## 本地验收

```bash
npm run accept:cache
# 或：SITE_BASE=https://www.example.com REVALIDATE_SECRET=... npm run accept:cache
```
