# Deploy ↔ WebDesign：HTML 缓存桥契约

WebDesign 在调用 `POST /v1/pages/deploy-site` 时附带下列字段。Deploy（`cizhenyu_deploy`）已实现：注入 `HTML_CACHE_EPOCH` / TTL、按 `ensureHtmlCacheRules` 写 Zone Cache Rules、`syncCmsFrontendSite` 仅 workers、以及桥端点 `POST /v1/cf/ensure-cache-rules`（`/v1/pages/ensure-cache-rules` 别名）。WebDesign 部署后仍会再调一次该端点（失败不阻断部署）。

## 1. 部署 payload（每次发布）

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `htmlCacheEpoch` | string (unix ms) | 本次部署世代；**单调递增** |
| `htmlCacheTtlSeconds` | number | 默认 `172800`（≥86400） |
| `ensureHtmlCacheRules` | boolean | 为 true 时：绑定自定义域后幂等写入 Zone Cache Rules |
| `env.HTML_CACHE_EPOCH` | string | 注入 Pages / Workers 项目环境变量（同 `pagesEnv` / `workersEnv` / `vars` 兼容键） |
| `env.HTML_CACHE_TTL_SECONDS` | string | 可选，与 TTL 对齐 |
| `syncCmsFrontendSite` | boolean | `publishMode=cms`（workers）时登记 FrontendSite webhook |
| `ensureFrontendSiteOrigin` | boolean | 为 true 时亦 upsert FrontendSite（含 static/Pages）：写入展示站 Origin，供会员登录态挂件白名单；与 SSR/revalidate 解耦 |

Workers 运行时用 `HTML_CACHE_EPOCH` 作为 Cache API 键前缀；不 bump 则同 colo 可能继续命中旧 HTML 直至 TTL。

## 2. 建议桥端点（Deploy 实现）

### `POST /v1/cf/ensure-cache-rules`

Body：

```json
{
  "hostname": "www.example.com",
  "zoneId": "…",
  "zoneName": "example.com",
  "ttlSeconds": 172800,
  "rules": [
    {
      "description": "cizhenyu-deploy:api:www.example.com",
      "expression": "(http.host eq \"www.example.com\" and starts_with(http.request.uri.path, \"/api/\"))",
      "action": "set_cache_settings",
      "cache": false
    },
    {
      "description": "cizhenyu-deploy:html:www.example.com",
      "expression": "(http.host eq \"www.example.com\" and http.request.method eq \"GET\" and not starts_with(http.request.uri.path, \"/api/\"))",
      "action": "set_cache_settings",
      "cache": true,
      "edgeTtl": 172800
    }
  ]
}
```

行为：按 `description` 幂等创建或更新；`*.pages.dev` / `*.workers.dev` 可直接 `{ ok: true, skipped: true }`。

CMS 改稿 → FrontendSite webhook → 站点 `/api/revalidate`：带 **改动集合** `collections` 与/或 **详情/列表** `paths`（单条·局部）；仅大改/发版用 `purge=all`。Zone 侧优先 **files / prefixes**（非整 host）。

TTL：`htmlCacheTtlSeconds` / `env.HTML_CACHE_TTL_SECONDS` 与 Zone `edgeTtl` 对齐；workers 运行时 `resolveHtmlCacheTtlSeconds` **优先读 env**，其次 `site.config.cache.revalidateSeconds`。

别名：`POST /v1/pages/ensure-cache-rules`（WebDesign 会依次尝试）。

## 3. 产物侧（WebDesign 已做）

- `deployTarget=pages`：`scripts/build-with-target.mjs` 写入 `dist/_headers`（公开 HTML 长缓存；`/api/*` no-store）+ `_redirects`。
- 站点目录 `.cizhenyu-cache.json` 持久化最近 `htmlCacheEpoch`。

## 4. 验收

- pages：`ACCEPT_CACHE_MODE=pages npm run accept:cache`（不强制 revalidate POST）
- workers：`ACCEPT_CACHE_MODE=workers` + 有效 `REVALIDATE_SECRET`
