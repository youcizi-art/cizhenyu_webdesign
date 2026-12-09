#!/usr/bin/env node
/**
 * WebDesign Studio 本机服务 (:20190)：
 * - 管理 {workRoot}/sites/<siteKey> Astro v7 单站工程、蓝图与 B2B 模块契约编译；
 * - 通过 Deploy 能力桥无头驱动 dsh / opencode 内核，经 SSE 实时回传构建过程；
 * - 守护 Astro Dev 预览服务并提供一键 CMS Seed 注入与 Cloudflare 边缘部署入口。
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import {
  attachSiteSseClient,
  getActiveTurnSnapshot,
  readSiteChatHistory,
  startHeadlessBuildTurn,
  stopHeadlessBuildTurn,
} from './server/agent-stream-runner.mjs';
import {
  B2B_INDUSTRY_PRESETS,
  B2B_MODULES,
  B2B_MODULE_GROUPS,
  COLOR_PALETTE_PRESETS,
  SUPPORTED_LOCALE_OPTIONS,
} from './server/b2b-catalog.mjs';
import {
  compileAgentPrompt,
  materializeBlueprintIntoSite,
  readSiteBlueprint,
  saveSiteBlueprint,
} from './server/blueprint-compiler.mjs';
import {
  deployStandaloneSiteViaBridge,
  dispatchToDeployAgent,
  getBridgeContextSafe,
  injectSeedViaBridge,
  listDeployAgents,
  listDeployTools,
} from './server/bridge-client.mjs';
import {
  codeStamp,
  defaultPort,
  ensureHome,
  pidPath,
  portPath,
  ROOT,
} from './server/paths.mjs';
import { reapOrphanPreviewsOnBoot } from './server/preview-manager.mjs';
import {
  auditSiteSeoGeo,
  buildSiteForProduction,
  createSiteProject,
  deleteSiteProject,
  getSiteDetail,
  inspectSiteCmsContract,
  listSites,
  refreshSiteInjectedAssets,
  saveUploadedSiteAsset,
  startSitePreview,
  stopAllPreviews,
  stopSitePreview,
  triggerSiteNpmInstall,
} from './server/site-manager.mjs';
import { TEMPLATE_RECIPES } from './server/template-recipes.mjs';

ensureHome();
writeFileSync(pidPath(), String(process.pid), 'utf8');
reapOrphanPreviewsOnBoot();
const STARTED_CODE_STAMP = codeStamp();
const MAX_BODY_BYTES = 12 * 1024 * 1024;

function readJsonBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('请求体过大（上限 12MB）'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolveBody({});
      try {
        resolveBody(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function mimeType(file) {
  switch (extname(file).toLowerCase()) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.js':
    case '.mjs':
      return 'text/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.svg':
      return 'image/svg+xml';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.json':
      return 'application/json; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

function serveStaticFile(res, urlPath) {
  const publicDir = join(ROOT, 'public');
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const candidate = normalize(join(publicDir, rel));
  if (!candidate.startsWith(publicDir)) {
    sendJson(res, 403, { ok: false, error: 'Forbidden' });
    return;
  }
  const target = existsSync(candidate) ? candidate : join(publicDir, 'index.html');
  if (!existsSync(target)) {
    sendJson(res, 404, { ok: false, error: 'UI assets not built (public/index.html missing)' });
    return;
  }
  res.writeHead(200, { 'Content-Type': mimeType(target) });
  res.end(readFileSync(target));
}

function openExternalUrl(url) {
  if (!/^https?:\/\//i.test(url)) return;
  if (process.env.CIZHENYU_NO_BROWSER_OPEN === '1') return;
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

function openLocalFolder(folderPath) {
  if (process.platform === 'win32') {
    spawn('explorer.exe', [folderPath.replace(/\//g, '\\')], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [folderPath], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [folderPath], { detached: true, stdio: 'ignore' }).unref();
  }
}

async function resolveInjectableToolIds() {
  const desired = new Set(['webdesign', 'cmsmcp', 'crmmcp']);
  const toolsRes = await listDeployTools();
  const installedIds = new Set();
  for (const t of toolsRes.tools || []) {
    if (t.installed) {
      installedIds.add(t.id);
      if (t.enabled && t.id === 'firecrawl') {
        desired.add('firecrawl');
      }
    }
  }
  if (installedIds.size > 0) {
    return [...desired].filter((id) => id === 'webdesign' || installedIds.has(id));
  }
  return ['webdesign', 'cmsmcp', 'crmmcp'];
}

function getCatalogPayload() {
  return {
    moduleGroups: B2B_MODULE_GROUPS,
    modules: B2B_MODULES,
    industries: B2B_INDUSTRY_PRESETS,
    palettes: COLOR_PALETTE_PRESETS,
    locales: SUPPORTED_LOCALE_OPTIONS,
    templates: TEMPLATE_RECIPES.map(({ agentDesignPrompt: _omit, ...pub }) => pub),
  };
}

async function handleRequest(req, res) {
  const method = req.method || 'GET';
  const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = parsedUrl.pathname;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return;
  }

  if (pathname === '/health' && method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      service: 'cizhenyu-webdesign',
      pid: process.pid,
      codeStamp: STARTED_CODE_STAMP,
    });
    return;
  }

  if (pathname === '/api/bootstrap' && method === 'GET') {
    const [ctx, agentsRes] = await Promise.all([
      getBridgeContextSafe(),
      listDeployAgents(),
    ]);
    const sitesInfo = listSites(ctx?.sitesDir || '');
    sendJson(res, 200, {
      ok: true,
      context: ctx,
      sitesRoot: sitesInfo.sitesRoot.replace(/\\/g, '/'),
      sites: sitesInfo.sites,
      agents: agentsRes.agents || [],
      catalog: getCatalogPayload(),
    });
    return;
  }

  if (pathname === '/api/open-folder' && method === 'POST') {
    const body = await readJsonBody(req);
    const ctx = await getBridgeContextSafe();
    const detail = getSiteDetail(body.siteKey, ctx?.sitesDir || '');
    openLocalFolder(detail.path);
    sendJson(res, 200, { ok: true, path: detail.path });
    return;
  }

  if (pathname === '/api/open-url' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body?.url) openExternalUrl(String(body.url));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/api/sites' && method === 'POST') {
    const body = await readJsonBody(req);
    const ctx = await getBridgeContextSafe();
    const site = createSiteProject(body, ctx?.sitesDir || '');
    sendJson(res, 200, { ok: true, site });
    return;
  }

  const siteMatch = pathname.match(/^\/api\/sites\/([a-zA-Z0-9-_]+)(?:\/([a-z-]+))?$/);
  if (siteMatch) {
    const siteKey = siteMatch[1];
    const subAction = siteMatch[2] || '';
    const ctx = await getBridgeContextSafe();
    const sitesDir = ctx?.sitesDir || '';

    if (!subAction && method === 'DELETE') {
      const out = deleteSiteProject(siteKey, sitesDir);
      sendJson(res, 200, { ok: true, ...out });
      return;
    }

    if (subAction === 'workspace' && method === 'GET') {
      const site = getSiteDetail(siteKey, sitesDir);
      const blueprint = readSiteBlueprint(site.path, site.siteKey);
      const history = readSiteChatHistory(site.path);
      const activeTurn = getActiveTurnSnapshot(site.siteKey);
      sendJson(res, 200, {
        ok: true,
        site,
        blueprint,
        messages: history.messages,
        activeTurn,
      });
      return;
    }

    if (subAction === 'stream' && method === 'GET') {
      const site = getSiteDetail(siteKey, sitesDir);
      attachSiteSseClient(site.siteKey, site.path, req, res);
      return;
    }

    if (subAction === 'blueprint' && method === 'POST') {
      const body = await readJsonBody(req);
      const site = getSiteDetail(siteKey, sitesDir);
      const saved = materializeBlueprintIntoSite(site.path, site.siteKey, body || {});
      sendJson(res, 200, {
        ok: true,
        blueprint: saved.blueprint,
        contractCount: saved.contractCount,
        site: getSiteDetail(siteKey, sitesDir),
      });
      return;
    }

    if (subAction === 'upload' && method === 'POST') {
      const body = await readJsonBody(req);
      const uploaded = saveUploadedSiteAsset(siteKey, body || {}, sitesDir);
      if (uploaded.kind === 'logo') {
        const site = getSiteDetail(siteKey, sitesDir);
        saveSiteBlueprint(site.path, site.siteKey, { logoPath: uploaded.relPath });
      }
      sendJson(res, 200, uploaded);
      return;
    }

    if (subAction === 'build' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = refreshSiteInjectedAssets(siteKey, sitesDir);
      const existingBp = readSiteBlueprint(detail.path, detail.siteKey);
      const isInitialBuild = Boolean(body.isInitialBuild ?? !existingBp.hasBuiltOnce);

      // 若附带蓝图变更或首次构建，先做确定性契约/配置/动态 Skill 装配
      const mergedBp = body.blueprint
        ? materializeBlueprintIntoSite(detail.path, detail.siteKey, {
            ...body.blueprint,
            hasBuiltOnce: true,
          }).blueprint
        : isInitialBuild
          ? materializeBlueprintIntoSite(detail.path, detail.siteKey, {
              ...existingBp,
              topic: existingBp.topic || String(body.prompt || '').trim(),
              hasBuiltOnce: true,
            }).blueprint
          : existingBp;

      const userMessage = String(body.prompt || '').trim() || mergedBp.topic;
      if (!userMessage) {
        sendJson(res, 400, { ok: false, error: '请输入站点主题或修改要求' });
        return;
      }

      const compiledPrompt = compileAgentPrompt({
        siteKey: detail.siteKey,
        blueprint: mergedBp,
        userMessage,
        isInitialBuild,
        activePreviewPath: String(body.activePreviewPath || ''),
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
      });

      const toolIds = await resolveInjectableToolIds();
      const agentId = String(body.agentId || 'dsh_agent').trim();

      // 若依赖已就绪且预览未起，后台顺带拉起预览供右栏实时查看
      if (detail.installStatus === 'ready' && !detail.preview?.running) {
        void startSitePreview(detail.siteKey, sitesDir).catch(() => {});
      }

      const started = await startHeadlessBuildTurn({
        siteKey: detail.siteKey,
        siteDir: detail.path,
        agentId,
        displayPrompt: userMessage,
        compiledPrompt,
        toolIds,
        skillDirs: [join(ROOT, 'skills')],
      });

      sendJson(res, 200, {
        ok: true,
        ...started,
        blueprint: mergedBp,
      });
      return;
    }

    if (subAction === 'build-stop' && method === 'POST') {
      const out = await stopHeadlessBuildTurn(siteKey);
      sendJson(res, 200, out);
      return;
    }

    if (subAction === 'audit' && method === 'GET') {
      const seoGeo = auditSiteSeoGeo(siteKey, sitesDir);
      const cmsContract = inspectSiteCmsContract(siteKey, sitesDir);
      sendJson(res, 200, { ok: true, seoGeo, cmsContract });
      return;
    }

    if (subAction === 'install' && method === 'POST') {
      triggerSiteNpmInstall(siteKey, sitesDir);
      sendJson(res, 200, { ok: true, site: getSiteDetail(siteKey, sitesDir) });
      return;
    }

    if (subAction === 'preview-start' && method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const preview = await startSitePreview(siteKey, sitesDir);
      if (preview?.url && body?.openBrowser === true) {
        openExternalUrl(preview.url);
      }
      sendJson(res, 200, { ok: true, preview });
      return;
    }

    if (subAction === 'preview-stop' && method === 'POST') {
      const preview = stopSitePreview(siteKey);
      sendJson(res, 200, { ok: true, preview });
      return;
    }

    if (subAction === 'inject-seed' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const result = await injectSeedViaBridge({
        siteKey: detail.namespace,
        seedDir: join(detail.path, 'seed'),
        cmsOrigin: body.cmsOrigin || ctx?.cms?.origin || '',
        skipExisting: Boolean(body.skipExisting),
      });
      sendJson(res, 200, { ok: true, result });
      return;
    }

    if (subAction === 'publish' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const built = await buildSiteForProduction(siteKey, sitesDir);
      const deployed = await deployStandaloneSiteViaBridge({
        siteKey: detail.namespace,
        displayName: detail.displayName,
        distDir: built.distDir,
        domain: String(body.domain || '').trim(),
        projectName: String(body.projectName || '').trim(),
        cmsOrigin: String(body.cmsOrigin || ctx?.cms?.origin || '').trim(),
        syncCmsFrontendSite: detail.dataSource === 'cms',
      });
      sendJson(res, 200, { ok: true, build: built, deploy: deployed });
      return;
    }

    if (subAction === 'open-agent' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = refreshSiteInjectedAssets(siteKey, sitesDir);
      const toolIds = await resolveInjectableToolIds();
      const dispatch = await dispatchToDeployAgent({
        agentId: body.agentId || 'dsh_agent',
        workspacePath: detail.path,
        toolIds,
        skillDirs: [join(ROOT, 'skills')],
      });
      sendJson(res, 200, { ok: true, dispatch });
      return;
    }
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { ok: false, error: `Unknown API endpoint: ${pathname}` });
    return;
  }

  serveStaticFile(res, pathname);
}

const port = Number(process.env.CIZHENYU_WEBDESIGN_PORT || defaultPort());
writeFileSync(portPath(), String(port), 'utf8');

const server = createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: message });
    }
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`cizhenyu-webdesign listening on http://127.0.0.1:${port}`);
});

function shutdown() {
  stopAllPreviews();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
