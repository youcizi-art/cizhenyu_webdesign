# 边缘 HTML 缓存策略（对齐 cizhenyu_astro）

> 目标：Cloudflare 免费架构下支撑 **日 UV ≥ 15000**。  
> 原则：**公开页长缓存落在 Pages 边缘；CMS 变更时精准失效；MISS 时 SSR，不把 UV 压力堆在 Workers。**

## 正确链路

```text
访客 → Cloudflare 边缘
  ├─ HIT（默认 48h）→ 直接返回 HTML（不进 Function）
  └─ MISS → Pages Function SSR → 写回边缘长缓存
       └─ Worker Cache API 仅作同 colo 回落

编辑保存 → POST /api/revalidate（no-store）
  → Zone Purge + 清 Worker 回落缓存
  → 下一位访客对该路径 MISS → SSR → 再写入 48h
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
