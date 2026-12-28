/**
 * Deploy 本机通用能力桥客户端（连接 127.0.0.1:13991 /v1/*）。
 *
 * Deploy 每次重启会重写 `.deploy-bridge.json` 并换新 Token；
 * 工具长驻进程环境变量可能仍是旧值，因此优先读最新凭据文件，env 仅作兜底，并在 401 时轮询候选。
 *
 * CMS/CRM/CF 登录态必须与工作台顶栏同源：走同一 /v1/context，并归一化字段。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { ROOT, resolveCredentialsDir, resolveSystemRoot } from './paths.mjs';

const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:13991';
const BRIDGE_FILE = '.deploy-bridge.json';

let lastGoodAuth = null;
/** Deploy /v1/context 偶发返回 authorized 但 zones=[]；缓存最近一次非空列表作兜底 */
let lastGoodCfZones = { accountId: '', zones: [], savedAt: 0 };

function normalizeCfZones(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item) continue;
    if (typeof item === 'string') {
      const name = item.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push({ id: name, name });
      continue;
    }
    if (typeof item !== 'object') continue;
    const name = String(item.name || item.zoneName || item.domain || item.host || '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({
      id: String(item.id || item.zoneId || name).trim() || name,
      name,
    });
  }
  return out;
}

function rememberCfZones(accountId, zones) {
  const list = normalizeCfZones(zones);
  if (!list.length) return;
  lastGoodCfZones = {
    accountId: String(accountId || '').trim(),
    zones: list,
    savedAt: Date.now(),
  };
}

function cachedCfZones(accountId) {
  const id = String(accountId || '').trim();
  if (!lastGoodCfZones.zones.length) return [];
  // 同账号或缓存未绑定账号时可用；超过 30 分钟作废
  if (Date.now() - lastGoodCfZones.savedAt > 30 * 60 * 1000) return [];
  if (id && lastGoodCfZones.accountId && lastGoodCfZones.accountId !== id) return [];
  return lastGoodCfZones.zones;
}

/** 与工作台 / geo 同源：从 Deploy 持久化状态读 systemRoot */
function readPersistedSystemRoot() {
  const candidates = [];
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    candidates.push(join(process.env.LOCALAPPDATA, 'cizhenyu_deploy', 'ops', 'work_root.json'));
  } else if (process.platform === 'darwin') {
    candidates.push(join(homedir(), 'Library', 'Application Support', 'cizhenyu_deploy', 'ops', 'work_root.json'));
  } else {
    candidates.push(join(homedir(), '.local', 'share', 'cizhenyu_deploy', 'ops', 'work_root.json'));
  }
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      const sr = String(parsed?.systemRoot || parsed?.system_root || '').trim();
      if (sr) return resolve(sr);
    } catch {
      // ignore
    }
  }
  return '';
}

function bridgeFileCandidates() {
  const files = new Set();
  const addDir = (d) => {
    if (d) files.add(join(resolve(d), BRIDGE_FILE));
  };
  const addAgentHome = (sys) => {
    if (!sys) return;
    files.add(join(resolve(sys), 'agents', 'dsh_agent', 'home', '.cizhenyu', 'deploy-bridge.json'));
  };

  const authDir = String(process.env.CIZHENYU_AUTH_DIR || '').trim();
  if (authDir) addDir(authDir);

  const sysRoot = String(process.env.CIZHENYU_SYSTEM_ROOT || '').trim();
  if (sysRoot) {
    addDir(join(sysRoot, 'credentials'));
    addAgentHome(sysRoot);
  }

  const persistedSys = readPersistedSystemRoot();
  if (persistedSys) {
    addDir(join(persistedSys, 'credentials'));
    addAgentHome(persistedSys);
  }

  const resolvedSys = resolveSystemRoot();
  addDir(resolveCredentialsDir());
  addDir(join(resolvedSys, 'credentials'));
  addAgentHome(resolvedSys);

  // 安装在 {systemRoot}/scripts/webdesign 时，上两级即系统根
  addDir(resolve(ROOT, '..', '..', 'credentials'));
  addAgentHome(resolve(ROOT, '..', '..'));

  return [...files];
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

function netErrorCode(err) {
  return String(err?.cause?.code || err?.code || err?.cause?.cause?.code || '');
}

function isConnectFailure(err) {
  const code = netErrorCode(err);
  if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|EHOSTUNREACH|EPIPE|UND_ERR_CONNECT/i.test(code)) {
    return true;
  }
  const msg = String(err?.message || '');
  return /磁帧鱼客户端未运行|fetch failed|network/i.test(msg);
}

function isAbortTimeout(err) {
  return (
    err?.name === 'AbortError' ||
    err?.cause?.name === 'AbortError' ||
    /This operation was aborted/i.test(String(err?.message || ''))
  );
}

function timeoutError(method, path, timeoutMs, waitedMs) {
  const waitedSec = Math.max(1, Math.round(waitedMs / 1000));
  const budgetSec = Math.round(timeoutMs / 1000);
  // 长耗时写操作超时 ≠ 连不上客户端；避免把「任务仍在跑」误报成连接失败
  if (timeoutMs >= 60000) {
    return new Error(
      `Deploy 操作超时（${method} ${path}，已等待 ${waitedSec}s / 上限 ${budgetSec}s）。` +
        `能力桥多半仍在执行建表/灌数/上传，并非客户端掉线；请先在磁帧鱼客户端确认任务是否已完成，再决定是否重试。`,
    );
  }
  return new Error(
    `连接磁帧鱼客户端超时（已等待 ${waitedSec}s），请确认客户端已打开后重试`,
  );
}

async function sendOnce(auth, method, path, body, timeoutMs) {
  const controller = new AbortController();
  const started = Date.now();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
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
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch (err) {
    if (isAbortTimeout(err)) {
      throw timeoutError(method, path, timeoutMs, Date.now() - started);
    }
    if (String(netErrorCode(err)).includes('ECONNREFUSED')) {
      throw new Error('磁帧鱼客户端未运行，请先打开磁帧鱼客户端');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function bridgeRequest(method, path, body = undefined, timeoutMs = 45000) {
  const candidates = lastGoodAuth
    ? [lastGoodAuth, ...resolveBridgeCandidates().filter((c) => c.token !== lastGoodAuth.token)]
    : resolveBridgeCandidates();
  if (!candidates.length) {
    throw new Error('未找到磁帧鱼客户端连接凭据，请先打开磁帧鱼客户端');
  }

  let lastErr = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const auth = candidates[i];
    try {
      const { status, data } = await sendOnce(auth, method, path, body, timeoutMs);
      if (status === 401) {
        if (lastGoodAuth?.token === auth.token) lastGoodAuth = null;
        lastErr = new Error('Deploy 能力桥凭据已过期，请重启磁帧鱼客户端后再试');
        continue;
      }
      if (status >= 400 || (data && data.ok === false)) {
        throw new Error(data?.message || data?.error || `Deploy 能力桥请求失败 (${status})`);
      }
      lastGoodAuth = auth;
      return data;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      // 仅「连不上」时换下一组凭据；操作超时不重试，避免建表/部署被跑两遍
      if (isConnectFailure(lastErr) && i < candidates.length - 1) {
        if (lastGoodAuth?.token === auth.token) lastGoodAuth = null;
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr || new Error('Deploy 能力桥凭据已过期，请重启磁帧鱼客户端后再试');
}

function offlineContext(message = '') {
  return {
    ok: false,
    bridgeOffline: true,
    message,
    sitesDir: '',
    objectDir: '',
    cms: { loggedIn: false, origin: null, sites: [] },
    crm: { loggedIn: false, origin: null },
    cf: { authorized: false, accountId: null, zones: [] },
  };
}

function mapBridgeContext(data, projectId = '') {
  const cms = data?.cms && typeof data.cms === 'object' ? data.cms : {};
  const crm = data?.crm && typeof data.crm === 'object' ? data.crm : {};
  const cf = data?.cf && typeof data.cf === 'object' ? data.cf : {};
  const accountId = cf.accountId || cf.account_id || null;
  const authorized = Boolean(cf.authorized ?? cf.ok ?? accountId);
  let zones = normalizeCfZones(cf.zones);
  if (authorized && zones.length) {
    rememberCfZones(accountId, zones);
  } else if (authorized && !zones.length) {
    zones = cachedCfZones(accountId);
  }
  return {
    ok: true,
    bridgeOffline: false,
    message: '',
    sitesDir: data?.sitesDir || '',
    objectDir: data?.objectDir || '',
    workRoot: data?.workRoot || '',
    systemRoot: data?.systemRoot || '',
    cms: {
      loggedIn: Boolean(cms.loggedIn ?? cms.logged_in ?? cms.ok),
      origin: cms.origin || cms.baseUrl || cms.url || null,
      username: cms.username || cms.user || undefined,
      sites: Array.isArray(cms.sites) ? cms.sites : [],
    },
    crm: {
      loggedIn: Boolean(crm.loggedIn ?? crm.logged_in ?? crm.ok),
      origin: crm.origin || crm.baseUrl || crm.url || null,
      username: crm.username || crm.user || undefined,
    },
    cf: {
      authorized,
      accountId,
      zones,
    },
    projectId: data?.projectId || projectId || null,
    project: data?.project || null,
  };
}

/**
 * 与工作台顶栏同源：读取 Deploy /v1/context 并归一化 CMS/CRM/CF 状态。
 * Deploy 偶发超时或返回空 zones：加长超时、空 zones 时短重试，并用最近成功列表兜底。
 */
export async function getBridgeContextSafe(projectId = '') {
  const q = projectId ? `?projectId=${encodeURIComponent(String(projectId).trim())}` : '';
  const path = `/v1/context${q}`;
  let lastErr = null;
  // 最多 3 次：应对桥接慢 / CF zones 偶发空数组
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      if (attempt) await new Promise((r) => setTimeout(r, 400 * attempt));
      const data = await bridgeRequest('GET', path, undefined, 20000);
      const mapped = mapBridgeContext(data, projectId);
      const zonesLen = mapped.cf.zones.length;
      if (mapped.cf.authorized && zonesLen === 0 && attempt < 2) {
        // 已授权却无域名：再拉一次（常见为 Deploy 侧 zones 拉取未完成）
        lastErr = new Error('cf zones empty while authorized');
        continue;
      }
      return mapped;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      // 超时/连接失败：若有缓存 zones 且最近授权过，可合成半在线 context
      if (attempt < 2) continue;
    }
  }

  if (lastGoodCfZones.zones.length && Date.now() - lastGoodCfZones.savedAt < 30 * 60 * 1000) {
    return {
      ...offlineContext(lastErr instanceof Error ? lastErr.message : String(lastErr || '')),
      ok: true,
      bridgeOffline: Boolean(lastErr),
      message: lastErr ? String(lastErr.message || lastErr) : '',
      cf: {
        authorized: true,
        accountId: lastGoodCfZones.accountId || null,
        zones: lastGoodCfZones.zones,
      },
    };
  }

  return offlineContext(lastErr instanceof Error ? lastErr.message : String(lastErr || ''));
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

/** 与原生 Agent / Deploy 同源的模型目录（含 Free Token 直连商家） */
export async function listSiteAgentModels(agentId = 'dsh_agent') {
  const q = new URLSearchParams({ agentId: String(agentId || 'dsh_agent') });
  return bridgeRequest('GET', `/v1/site-agent/models?${q.toString()}`, undefined, 25000);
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

/**
 * 执行底层会话命令（DSH：commands.execute / permissionPresets.set；
 * OpenCode：返回 unsupported+degrade，由宿主降级为 prompt）。
 */
export async function executeSiteAgentCommand(payload) {
  return bridgeRequest('POST', '/v1/site-agent/command', payload, 45000);
}

/** CMS 灌数（含媒体上传）常见 >3min；过短会把仍在执行的任务误报成「连接超时」 */
export async function injectSeedViaBridge(payload) {
  return bridgeRequest('POST', '/v1/cms/inject-seed', payload, 600000);
}

/** 建表 / 清空重构在集合多时同样偏慢 */
export async function bootstrapSiteViaBridge(payload) {
  return bridgeRequest('POST', '/v1/cms/bootstrap-site', payload, 600000);
}

/** CF Pages/Workers 上传与绑定域名，大站常超过 4min */
export async function deployStandaloneSiteViaBridge(payload) {
  return bridgeRequest('POST', '/v1/pages/deploy-site', payload, 900000);
}

/** 通知 Deploy 主窗切换导航（如资源 · 托管域名） */
export async function navigateDeployUi(payload) {
  return bridgeRequest('POST', '/v1/context/navigate', payload, 8000);
}

export async function callMcpTool(toolId, mcpTool, args = {}, timeoutMs = 45000) {
  return bridgeRequest(
    'POST',
    '/v1/tools/call',
    { toolId, toolName: mcpTool, mcpTool, arguments: args },
    timeoutMs,
  );
}
