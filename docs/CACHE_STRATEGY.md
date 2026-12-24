# 边缘 HTML 缓存

> **仓库真源**（改这里，再同步到各 `templates/*/docs/CACHE_STRATEGY.md`）。  
> 口径：`docs/AGENT_CANON.md` §4；桥契约：`docs/DEPLOY_CACHE_BRIDGE.md`。  
> static → pages（**forum/qa 仍 workers**）；cms → `workers_static_assets` + `/api/revalidate`。禁止第二套读法。

## 原则

公开页默认 **48h** 边缘 HIT（最低 24h）。新鲜度靠 **页级 / 集合级 Zone Purge** + `HTML_CACHE_EPOCH`，勿用短 TTL 冒充。

| 形态 | HIT 路径 |
| --- | --- |
| workers | 边缘 → MISS 时 SSR(CMS) → 写回 48h |
| pages | 烤 HTML + `dist/_headers`；改 seed 后重建部署 |

## 失效粒度（workers / CMS）

`POST /api/revalidate`（secret 校验）支持三档，**默认按改动面局部失效，不是每次全站**：

| 方式 | Body | 效果 |
| --- | --- | --- |
| **单条 / 指定页** | `paths: ["/products/slug", "/articles/slug"]` | 只清这些 URL（含各 locale 展开） |
| **集合局部** | `collections: ["product"]` 或 `{ns}_product` | 按 `revalidate-map` 清该集合相关列表/入口前缀 |
| **Chrome 局部** | `purge: "chrome"` | 导航/公司信息等头尾影响的入口页 |
| **全量** | `purge: "all"` | `/*` 全站（仍可用；CMS 大改或发版时） |

CMS 改稿 → FrontendSite webhook 应带 **改动集合 + 详情/列表 paths**；禁止无脑 `purge=all`。静态 pages 无 runtime revalidate：改 seed 后重建部署。

## TTL 真源

1. `site.config.cache.revalidateSeconds`（默认 172800）— 构建 `_headers` / 本地默认  
2. Deploy 注入 `HTML_CACHE_TTL_SECONDS` — **workers 运行时优先**（可在 Deploy 改 TTL，无需改仓库）  
3. 同次部署：`htmlCacheTtlSeconds` + Zone Cache Rules `edgeTtl`（见桥契约）

## 前端

1. workers：`applyCacheHeaders`（读上表 TTL）  
2. pages：构建写 `_headers`  
3. 验收：`npm run accept:cache`（看 `cf-cache-status: HIT`）

自定义域：Deploy 写入 Cache Rules（api no-store + html 长 TTL）。详情见 `DEPLOY_CACHE_BRIDGE.md`。
