/**
 * 部署后 HTML 边缘缓存补齐：
 * 1) 每次部署 bump HTML_CACHE_EPOCH（传给 Deploy 注入 Pages/Workers 环境变量）
 * 2) 自定义域绑定后，尽量通过 Deploy 桥或 CF API 写入 Zone Cache Rules
 *
 * Cache Rules 描述约定（与 CACHE_STRATEGY.md 一致）：
 * - cizhenyu-deploy:api:{host}  → /api/* 不缓存
 * - cizhenyu-deploy:html:{host} → 公开 GET HTML 边缘 48h
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bridgeRequest, getBridgeContextSafe } from './bridge-client.mjs';

export const DEFAULT_HTML_CACHE_TTL = 172_800;
const CACHE_STATE_FILE = '.cizhenyu-cache.json';

export function readSiteCacheState(siteDir) {
  const file = join(siteDir, CACHE_STATE_FILE);
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
}

export function writeSiteCacheState(siteDir, patch = {}) {
  const prev = readSiteCacheState(siteDir);
  const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  writeFileSync(join(siteDir, CACHE_STATE_FILE), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

/** 组装 deploy-site payload 的缓存字段（Deploy 应注入 env 并尽量写 Cache Rules） */
export function attachDeployCacheFields(payload = {}, { siteDir = '', siteKey = '', ttlSeconds } = {}) {
  const state = siteDir ? readSiteCacheState(siteDir) : {};
  const htmlCacheEpoch = nextHtmlCacheEpoch(state.htmlCacheEpoch);
  const ttl =
    Number(ttlSeconds) > 0
      ? Number(ttlSeconds)
      : Number(state.ttlSeconds) > 0
        ? Number(state.ttlSeconds)
        : DEFAULT_HTML_CACHE_TTL;
  const env = {
    ...(payload.env && typeof payload.env === 'object' ? payload.env : {}),
    ...buildDeployCacheEnv({ htmlCacheEpoch, siteKey, ttlSeconds: ttl }),
  };
  if (siteDir) {
    writeSiteCacheState(siteDir, { htmlCacheEpoch, ttlSeconds: ttl });
  }
  return {
    ...payload,
    htmlCacheEpoch,
    ensureHtmlCacheRules: true,
    htmlCacheTtlSeconds: ttl,
    env,
    // 兼容旧字段名
    vars: { ...(payload.vars || {}), ...env },
    pagesEnv: { ...(payload.pagesEnv || {}), ...env },
    workersEnv: { ...(payload.workersEnv || {}), ...env },
  };
}

export function nextHtmlCacheEpoch(prev = '') {
  const now = String(Date.now());
  const p = String(prev || '').trim();
  if (!p) return now;
  // 保证单调递增（同毫秒重入时 +1）
  if (/^\d+$/.test(p) && BigInt(p) >= BigInt(now)) return String(BigInt(p) + 1n);
  return now;
}

export function buildDeployCacheEnv({
  htmlCacheEpoch,
  revalidateSecret = '',
  siteKey = '',
  ttlSeconds = DEFAULT_HTML_CACHE_TTL,
} = {}) {
  const env = {
    HTML_CACHE_EPOCH: String(htmlCacheEpoch || nextHtmlCacheEpoch()),
  };
  if (revalidateSecret) env.REVALIDATE_SECRET = String(revalidateSecret);
  if (siteKey) env.SITE_KEY = String(siteKey);
  env.HTML_CACHE_TTL_SECONDS = String(
    Math.max(86_400, Number(ttlSeconds) || DEFAULT_HTML_CACHE_TTL),
  );
  return env;
}

function ruleDescriptions(host) {
  const h = String(host || '').trim().toLowerCase();
  return {
    api: `cizhenyu-deploy:api:${h}`,
    html: `cizhenyu-deploy:html:${h}`,
  };
}

/**
 * 优先走 Deploy 桥原生能力；若桥不支持则尝试 /v1/tools/call 透传。
 * 不抛错打断部署——返回 { ok, skipped?, detail }。
 */
export async function ensureZoneHtmlCacheRules({
  hostname,
  ttlSeconds = DEFAULT_HTML_CACHE_TTL,
  zoneId = '',
  zoneName = '',
} = {}) {
  const host = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];
  if (!host || host.endsWith('.pages.dev') || host.endsWith('.workers.dev')) {
    return {
      ok: true,
      skipped: true,
      detail: 'pages.dev/workers.dev 跳过 Zone Cache Rules，依赖产物 _headers / 响应头',
    };
  }

  const ttl = Math.max(86_400, Number(ttlSeconds) || DEFAULT_HTML_CACHE_TTL);
  const desc = ruleDescriptions(host);
  const payload = {
    hostname: host,
    zoneId: String(zoneId || '').trim() || undefined,
    zoneName: String(zoneName || '').trim() || host,
    ttlSeconds: ttl,
    rules: [
      {
        description: desc.api,
        expression: `(http.host eq "${host}" and starts_with(http.request.uri.path, "/api/"))`,
        action: 'set_cache_settings',
        cache: false,
      },
      {
        description: desc.html,
        expression: `(http.host eq "${host}" and http.request.method eq "GET" and not starts_with(http.request.uri.path, "/api/"))`,
        action: 'set_cache_settings',
        cache: true,
        edgeTtl: ttl,
      },
    ],
  };

  // 1) 原生桥端点（若 Deploy 已实现）
  for (const path of ['/v1/cf/ensure-cache-rules', '/v1/pages/ensure-cache-rules']) {
    try {
      const data = await bridgeRequest('POST', path, payload, 60000);
      return { ok: true, via: path, detail: data };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/404|未知|not found|不存在/i.test(msg)) continue;
      // 其它错误继续试下一通道
      if (!/401|凭据|超时|ECONNREFUSED/i.test(msg)) {
        // keep trying alternate
      }
    }
  }

  // 2) MCP / tools 透传（Deploy 若注册了 cf_ensure_cache_rules 一类工具）
  for (const toolName of [
    'cf_ensure_cache_rules',
    'ensure_cache_rules',
    'cf_cache_rules_ensure',
  ]) {
    try {
      const data = await bridgeRequest(
        'POST',
        '/v1/tools/call',
        { toolId: 'cloudflare', toolName, mcpTool: toolName, arguments: payload },
        60000,
      );
      return { ok: true, via: `tools:${toolName}`, detail: data };
    } catch {
      // ignore
    }
  }

  return {
    ok: false,
    skipped: true,
    detail:
      'ensure-cache-rules 未成功（Deploy 未运行/旧版二进制/凭证缺 Cache Rules 权限，或桥不可达）。部署 payload 已带 ensureHtmlCacheRules；可依赖 dist/_headers，或升级/重启 Deploy 后重试。',
    requested: payload,
  };
}

/** 从 context.zones 按 hostname 解析 zone */
export function matchZoneForHost(zones, hostname) {
  const host = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];
  if (!host || !Array.isArray(zones)) return null;
  const labels = host.split('.');
  for (let i = 0; i < labels.length - 1; i += 1) {
    const candidate = labels.slice(i).join('.');
    const hit = zones.find((z) => String(z.name || '').toLowerCase() === candidate);
    if (hit) return hit;
  }
  return null;
}

export async function ensureCacheRulesAfterDeploy({
  domain = '',
  hostnames = [],
  ttlSeconds = DEFAULT_HTML_CACHE_TTL,
} = {}) {
  const hosts = [
    ...new Set(
      [domain, ...(Array.isArray(hostnames) ? hostnames : [])]
        .map((h) =>
          String(h || '')
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .split('/')[0],
        )
        .filter(Boolean),
    ),
  ];
  if (!hosts.length) {
    return { ok: true, skipped: true, detail: '无自定义域名，跳过 Zone Cache Rules', results: [] };
  }

  let zones = [];
  try {
    const ctx = await getBridgeContextSafe();
    zones = ctx?.cf?.zones || [];
  } catch {
    zones = [];
  }

  const results = [];
  for (const host of hosts) {
    const zone = matchZoneForHost(zones, host);
    const r = await ensureZoneHtmlCacheRules({
      hostname: host,
      ttlSeconds,
      zoneId: zone?.id || '',
      zoneName: zone?.name || '',
    });
    results.push({ host, ...r });
  }
  const anyOk = results.some((r) => r.ok && !r.skipped);
  const allSkipped = results.every((r) => r.skipped);
  return {
    ok: anyOk || allSkipped,
    skipped: allSkipped,
    results,
  };
}
