/**
 * Deploy 本机通用能力桥客户端（连接 127.0.0.1:13991 /v1/*）。
 *
 * Deploy 每次重启会重写 `.deploy-bridge.json` 并换新 Token；
 * 工具长驻进程环境变量可能仍是旧值，因此优先读最新凭据文件，env 仅作兜底，并在 401 时轮询候选。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { resolveCredentialsDir, resolveSystemRoot } from './paths.mjs';

const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:13991';
const BRIDGE_FILE = '.deploy-bridge.json';

let lastGoodAuth = null;

function bridgeFileCandidates() {
  const files = [];
  const pushCred = (dir) => {
    if (!dir) return;
    files.push(join(resolve(dir), BRIDGE_FILE));
  };
  const authDir = String(process.env.CIZHENYU_AUTH_DIR || '').trim();
  if (authDir) pushCred(authDir);
  const sysRoot = String(process.env.CIZHENYU_SYSTEM_ROOT || '').trim();
  if (sysRoot) pushCred(join(resolve(sysRoot), 'credentials'));
  pushCred(resolveCredentialsDir());
  pushCred(join(resolveSystemRoot(), 'credentials'));
  files.push(
    join(resolveSystemRoot(), 'agents', 'dsh_agent', 'home', '.cizhenyu', 'deploy-bridge.json'),
  );
  return [...new Set(files)];
}

function resolveBridgeCandidates() {
  const fromFiles = [];
  for (const file of bridgeFileCandidates()) {
    if (!existsSync(file)) continue;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      const token = String(parsed?.token || '').trim();
      if (!token) continue;
      fromFiles.push({
        baseUrl: String(parsed?.baseUrl || parsed?.url || DEFAULT_BRIDGE_URL).replace(/\/$/, ''),
        token,
        mtime: statSync(file).mtimeMs,
      });
    } catch {
      // ignore
    }
  }
  fromFiles.sort((a, b) => b.mtime - a.mtime);

  const list = fromFiles.map(({ baseUrl, token }) => ({ baseUrl, token }));
  const envToken = String(process.env.CIZHENYU_DEPLOY_BRIDGE_TOKEN || '').trim();
  if (envToken) {
    list.push({
      baseUrl: String(process.env.CIZHENYU_DEPLOY_BRIDGE_URL || DEFAULT_BRIDGE_URL).replace(
        /\/$/,
        '',
      ),
      token: envToken,
    });
  }

  const seen = new Set();
  return list.filter((c) => {
    if (seen.has(c.token)) return false;
    seen.add(c.token);
    return true;
  });
}

async function sendOnce(auth, method, path, body, timeoutMs) {
  const headers = { Accept: 'application/json' };
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${auth.baseUrl}${path}`, {
    method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function bridgeRequest(method, path, body = undefined, timeoutMs = 45000) {
  const candidates = lastGoodAuth
    ? [lastGoodAuth, ...resolveBridgeCandidates().filter((c) => c.token !== lastGoodAuth.token)]
    : resolveBridgeCandidates();
  if (!candidates.length) {
    throw new Error('未找到磁帧鱼客户端连接凭据，请先打开磁帧鱼客户端');
  }

  for (const auth of candidates) {
    const { status, data } = await sendOnce(auth, method, path, body, timeoutMs);
    if (status === 401) {
      if (lastGoodAuth?.token === auth.token) lastGoodAuth = null;
      continue;
    }
    if (status >= 400 || (data && data.ok === false)) {
      throw new Error(data?.message || `Deploy 能力桥请求失败 (${status})`);
    }
    lastGoodAuth = auth;
    return data;
  }
  throw new Error('Deploy 能力桥凭据已过期，请重启磁帧鱼客户端后再试');
}

export async function getBridgeContextSafe() {
  try {
    return await bridgeRequest('GET', '/v1/context', undefined, 8000);
  } catch (err) {
    return {
      ok: false,
      bridgeOffline: true,
      message: err instanceof Error ? err.message : String(err),
      cms: { loggedIn: false, origin: null, sites: [] },
      crm: { loggedIn: false, origin: null },
      cf: { authorized: false, accountId: null, zones: [] },
    };
  }
}

export async function listDeployTools() {
  try {
    return await bridgeRequest('GET', '/v1/tools', undefined, 10000);
  } catch {
    return { ok: false, tools: [] };
  }
}

export async function listDeployAgents() {
  try {
    return await bridgeRequest('GET', '/v1/agents', undefined, 10000);
  } catch {
    return { ok: false, agents: [] };
  }
}

export async function dispatchToDeployAgent(payload) {
  return bridgeRequest('POST', '/v1/agents/dispatch', payload, 60000);
}

export async function prepareDeployWorkspace(payload) {
  return bridgeRequest('POST', '/v1/agents/prepare', payload, 45000);
}

export async function startSiteAgentTurn(payload) {
  return bridgeRequest('POST', '/v1/site-agent/turn/start', payload, 60000);
}

export async function getSiteAgentTurnStatus(turnId, afterSeq = 0) {
  const q = new URLSearchParams({
    turnId: String(turnId || ''),
    afterSeq: String(afterSeq || 0),
  });
  return bridgeRequest('GET', `/v1/site-agent/turn/status?${q.toString()}`, undefined, 20000);
}

export async function cancelSiteAgentTurn(turnId) {
  return bridgeRequest('POST', '/v1/site-agent/turn/cancel', { turnId }, 20000);
}

export async function deleteSiteAgentSession(agentId, sessionId, extra = {}) {
  return bridgeRequest(
    'POST',
    '/v1/site-agent/session/delete',
    {
      agentId,
      sessionId: sessionId || '',
      workspacePath: extra.workspacePath || '',
      title: extra.title || '',
    },
    35000,
  );
}

export async function getSiteAgentModels(agentId = 'dsh_agent') {
  const q = new URLSearchParams({ agentId: String(agentId || 'dsh_agent') });
  return bridgeRequest('GET', `/v1/site-agent/models?${q.toString()}`, undefined, 30000);
}

export async function selectSiteAgentModel(payload) {
  return bridgeRequest('POST', '/v1/site-agent/models/select', payload, 45000);
}

export async function upsertSiteAgentProvider(payload) {
  return bridgeRequest('POST', '/v1/site-agent/providers/upsert', payload, 45000);
}

export async function deleteSiteAgentProvider(payload) {
  return bridgeRequest('POST', '/v1/site-agent/providers/delete', payload, 45000);
}

export async function runFreeTokenAction(action) {
  return bridgeRequest('POST', '/v1/site-agent/free-token/action', { action }, 45000);
}

export async function injectSeedViaBridge(payload) {
  return bridgeRequest('POST', '/v1/cms/inject-seed', payload, 180000);
}

export async function deployStandaloneSiteViaBridge(payload) {
  return bridgeRequest('POST', '/v1/pages/deploy-site', payload, 240000);
}

export async function callMcpTool(toolId, mcpTool, args = {}, timeoutMs = 45000) {
  return bridgeRequest(
    'POST',
    '/v1/tools/call',
    { toolId, toolName: mcpTool, mcpTool, arguments: args },
    timeoutMs,
  );
}
