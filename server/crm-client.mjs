/**
 * Deploy CRM session → HTTP client for sites / hosts registration.
 * Mirrors crmmcp tools_sites against /api/admin/sites*.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function readJsonSafe(file) {
  try {
    const raw = readFileSync(file, 'utf8');
    const data = JSON.parse(raw.replace(/^\uFEFF/, ''));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

function candidateSessionDirs() {
  const out = [];
  for (const key of ['LOCALAPPDATA', 'APPDATA']) {
    const base = String(process.env[key] || '').trim();
    if (!base) continue;
    const p = join(base, 'cizhenyu-deploy', 'auth', 'crm');
    if (!out.includes(p)) out.push(p);
  }
  const home = homedir();
  for (const mid of ['Local', 'Roaming']) {
    const p = join(home, 'AppData', mid, 'cizhenyu-deploy', 'auth', 'crm');
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

function dirHasSession(dir) {
  if (!existsSync(dir)) return false;
  if (existsSync(join(dir, 'active.json'))) return true;
  try {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json') || name === 'active.json') continue;
      const data = readJsonSafe(join(dir, name));
      if (data && String(data.token || '').trim()) return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

function resolveSessionDir() {
  const env = String(
    process.env.CIZHENYU_CRM_SESSION_DIR || process.env.CRM_SESSION_DIR || '',
  ).trim();
  if (env) return env;
  const candidates = candidateSessionDirs();
  for (const p of candidates) {
    if (dirHasSession(p)) return p;
  }
  return candidates[0] || join(homedir(), 'AppData', 'Local', 'cizhenyu-deploy', 'auth', 'crm');
}

function originKey(origin) {
  return String(origin || '').replace(/[^a-zA-Z0-9]/g, '_');
}

function normalizeOrigin(origin) {
  let s = String(origin || '').trim();
  if (!s) throw new Error('CRM 地址不能为空');
  if (!s.includes('://')) s = `https://${s}`;
  return s.replace(/\/+$/, '');
}

export function normalizeHost(raw) {
  let h = String(raw || '')
    .trim()
    .toLowerCase();
  if (!h) return '';
  try {
    if (h.includes('://')) h = new URL(h).hostname || '';
    else if (h.includes('/')) h = h.split('/')[0];
  } catch {
    /* ignore */
  }
  h = h.replace(/:\d+$/, '');
  if (h.startsWith('www.')) h = h.slice(4);
  return h.trim();
}

export function loadCrmSession(fallbackOrigin = '') {
  const dir = resolveSessionDir();
  const active = readJsonSafe(join(dir, 'active.json'));
  let origin = String(active?.origin || '').trim();
  if (!origin && fallbackOrigin) origin = normalizeOrigin(fallbackOrigin);

  if (origin) {
    origin = normalizeOrigin(origin);
    const session = readJsonSafe(join(dir, `${originKey(origin)}.json`));
    if (session && String(session.token || '').trim()) {
      return {
        origin: normalizeOrigin(String(session.origin || origin)),
        token: String(session.token).trim(),
        username: String(session.username || active?.username || ''),
        sessionDir: dir,
      };
    }
  }

  let newest = null;
  let newestAt = -1;
  try {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json') || name === 'active.json') continue;
      const data = readJsonSafe(join(dir, name));
      if (!data || !String(data.token || '').trim()) continue;
      const saved = Number(data.savedAt || data.saved_at || 0);
      if (saved >= newestAt) {
        newestAt = saved;
        newest = data;
      }
    }
  } catch {
    /* ignore */
  }

  if (newest) {
    return {
      origin: normalizeOrigin(String(newest.origin || '')),
      token: String(newest.token).trim(),
      username: String(newest.username || ''),
      sessionDir: dir,
    };
  }

  throw new Error(`未找到 CRM 登录会话（目录：${dir}）。请先在 Deploy「运营」登录 CRM。`);
}

async function crmRequest(session, method, path, body) {
  const url = `${session.origin}${path}`;
  const headers = {
    Authorization: `Bearer ${session.token}`,
    Accept: 'application/json',
    'User-Agent': 'cizhenyu-webdesign-crm/0.4',
  };
  const init = { method: method.toUpperCase(), headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let last = '';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (attempt) await new Promise((r) => setTimeout(r, 600 * attempt));
    try {
      const res = await fetch(url, init);
      const text = await res.text();
      let json = null;
      try {
        json = text.trim() ? JSON.parse(text) : null;
      } catch {
        json = { raw: text };
      }
      if (!res.ok) {
        last = `${path} → ${res.status}: ${text.slice(0, 400)}`;
        if (res.status >= 500 && attempt < 3) continue;
        throw new Error(last);
      }
      return json;
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
      if (attempt < 3) continue;
      throw new Error(last || `请求失败 ${path}`);
    }
  }
  throw new Error(last || `请求失败 ${path}`);
}

function unwrap(res) {
  if (res && typeof res === 'object' && 'data' in res) return res.data;
  return res;
}

function hostsFromSite(site) {
  const out = [];
  const raw = site?.hosts;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const n =
        typeof item === 'string'
          ? normalizeHost(item)
          : item && typeof item === 'object'
            ? normalizeHost(item.host)
            : '';
      if (n && !out.includes(n)) out.push(n);
    }
  }
  const primary = normalizeHost(site?.primary_host);
  if (primary && !out.includes(primary)) out.unshift(primary);
  return out;
}

export async function listCrmSites(fallbackOrigin = '') {
  const session = loadCrmSession(fallbackOrigin);
  const res = await crmRequest(session, 'GET', '/api/admin/sites');
  const data = unwrap(res);
  const items = Array.isArray(data) ? data : [];
  return { crmOrigin: session.origin, count: items.length, sites: items };
}

export async function createCrmSite({ name, hosts, copyFromSiteId, fallbackOrigin = '' }) {
  const session = loadCrmSession(fallbackOrigin);
  const hostList = [...new Set((hosts || []).map(normalizeHost).filter(Boolean))];
  if (!String(name || '').trim()) throw new Error('需要站点名称');
  if (!hostList.length) throw new Error('需要至少一个域名');
  const body = { name: String(name).trim(), hosts: hostList };
  if (copyFromSiteId) body.copy_from_site_id = String(copyFromSiteId).trim();
  const res = await crmRequest(session, 'POST', '/api/admin/sites', body);
  return { crmOrigin: session.origin, result: res, site: unwrap(res), hosts: hostList };
}

export async function addCrmSiteDomain({ siteId, domain, fallbackOrigin = '' }) {
  const session = loadCrmSession(fallbackOrigin);
  const id = String(siteId || '').trim();
  const host = normalizeHost(domain);
  if (!id) throw new Error('需要 site_id');
  if (!host) throw new Error('需要 domain');
  const existing = unwrap(await crmRequest(session, 'GET', `/api/admin/sites/${encodeURIComponent(id)}`));
  if (!existing || typeof existing !== 'object') throw new Error(`未找到 CRM 站点 ${id}`);
  const current = hostsFromSite(existing);
  if (current.includes(host)) {
    return {
      crmOrigin: session.origin,
      site_id: id,
      ok: true,
      unchanged: true,
      hosts: current,
      site: existing,
      message: '域名已在该站点中',
    };
  }
  const merged = [...current, host];
  const res = await crmRequest(session, 'PUT', `/api/admin/sites/${encodeURIComponent(id)}`, {
    hosts: merged,
  });
  return {
    crmOrigin: session.origin,
    site_id: id,
    ok: true,
    added: [host],
    hosts: merged,
    result: res,
    site: unwrap(res),
  };
}

/**
 * 开发预览：确保 CRM 有可绑定站点，并登记 loopback 主机（127.0.0.1 / localhost）。
 * 返回 { ok, origin, siteId, created?, error? }
 */
export async function ensureCrmWidgetPreviewBinding({
  siteKey,
  displayName,
  existingSiteId = '',
  fallbackOrigin = '',
} = {}) {
  let session;
  try {
    session = loadCrmSession(fallbackOrigin);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
  const origin = session.origin;
  const loopbackHosts = ['127.0.0.1', 'localhost'];
  const name =
    String(displayName || siteKey || 'WebDesign preview').trim() || 'WebDesign preview';
  const preferId = String(existingSiteId || '').trim();

  const tryAttachLoopback = async (siteId) => {
    for (const h of loopbackHosts) {
      try {
        await addCrmSiteDomain({ siteId, domain: h, fallbackOrigin: origin });
      } catch {
        // 域名可能已被其它站点占用；site_id 旁路仍可用于本机预览
      }
    }
  };

  try {
    const listed = await listCrmSites(origin).catch(() => null);
    const sites = Array.isArray(listed?.sites) ? listed.sites : [];
    const findOwner = (host) =>
      sites.find((s) => hostsFromSite(s).includes(host) && String(s?.status || 'active') === 'active');

    if (preferId) {
      await tryAttachLoopback(preferId);
      return { ok: true, origin, siteId: preferId, created: false };
    }

    const byName = sites.find(
      (s) => String(s?.name || '').trim() === name && String(s?.status || 'active') === 'active',
    );
    if (byName?.id) {
      await tryAttachLoopback(byName.id);
      return { ok: true, origin, siteId: String(byName.id), created: false };
    }

    // loopback 已被占用则直接复用占用方（精确 host 匹配即可出挂件）
    const owner =
      findOwner('127.0.0.1') || findOwner('localhost');
    if (owner?.id) {
      await tryAttachLoopback(owner.id);
      return { ok: true, origin, siteId: String(owner.id), created: false, reusedHostOwner: true };
    }

    try {
      const created = await createCrmSite({
        name,
        hosts: loopbackHosts,
        fallbackOrigin: origin,
      });
      const siteId = String(created.site?.id || '').trim();
      if (!siteId) {
        return { ok: false, origin, error: 'CRM 建站成功但未返回 site id' };
      }
      return { ok: true, origin, siteId, created: true, site: created.site };
    } catch (createErr) {
      // 并发/残留占用：再建失败时仍尝试按 host 找到站点
      const listedAgain = await listCrmSites(origin).catch(() => null);
      const sitesAgain = Array.isArray(listedAgain?.sites) ? listedAgain.sites : sites;
      const ownerAgain = sitesAgain.find(
        (s) =>
          (hostsFromSite(s).includes('127.0.0.1') || hostsFromSite(s).includes('localhost')) &&
          String(s?.status || 'active') === 'active',
      );
      if (ownerAgain?.id) {
        return {
          ok: true,
          origin,
          siteId: String(ownerAgain.id),
          created: false,
          reusedHostOwner: true,
        };
      }
      throw createErr;
    }
  } catch (err) {
    return {
      ok: false,
      origin,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Resolve production hostname from publish domain or deploy result URL.
 */
export function resolvePublishHostname(domain, deployed) {
  const fromDomain = normalizeHost(domain);
  if (fromDomain) return fromDomain;
  const url =
    deployed?.siteUrl ||
    deployed?.url ||
    deployed?.pagesDevUrl ||
    deployed?.workersDevUrl ||
    '';
  if (!url) return '';
  try {
    return normalizeHost(new URL(String(url)).hostname);
  } catch {
    return normalizeHost(url);
  }
}

/**
 * After CF deploy: create CRM site or attach hostname.
 * mode: create | attach | skip
 */
export async function registerCrmHostnameAfterDeploy({
  mode,
  hostname,
  siteName,
  crmSiteId,
  fallbackOrigin = '',
}) {
  const host = normalizeHost(hostname);
  const m = String(mode || 'skip').trim();
  if (m === 'skip' || !m) {
    return { ok: true, skipped: true, mode: 'skip' };
  }
  if (!host) {
    return {
      ok: false,
      mode: m,
      error: '无法解析部署域名：请绑定自定义域名，或确认 Cloudflare 返回了 *.pages.dev / *.workers.dev',
    };
  }
  try {
    if (m === 'create') {
      const created = await createCrmSite({
        name: String(siteName || host).trim() || host,
        hosts: [host],
        fallbackOrigin,
      });
      return {
        ok: true,
        mode: 'create',
        hostname: host,
        site_id: created.site?.id || null,
        site: created.site,
        crmOrigin: created.crmOrigin,
      };
    }
    if (m === 'attach') {
      const attached = await addCrmSiteDomain({
        siteId: crmSiteId,
        domain: host,
        fallbackOrigin,
      });
      return {
        ok: true,
        mode: 'attach',
        hostname: host,
        site_id: attached.site_id,
        site: attached.site,
        unchanged: Boolean(attached.unchanged),
        crmOrigin: attached.crmOrigin,
      };
    }
    return { ok: false, mode: m, error: `未知 CRM 登记模式: ${m}` };
  } catch (err) {
    return {
      ok: false,
      mode: m,
      hostname: host,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
