#!/usr/bin/env node
/**
 * WebDesign Studio v2 本机服务 (:20190)：
 * - 多站点类型蓝图编译（同步生成 SKILL.md 与首轮提示词供用户确认）；
 * - 多会话无头 Agent 调度（dsh RPC / opencode CLI）+ SSE 实时流 + Git Checkpoint 一键回退；
 * - 审美/SEO/假数据四维体检 + sites↔object 运营闭环同步。
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import {
  attachSiteSseClient,
  deleteSiteSession,
  getActiveTurnSnapshot,
  getSiteSessionDetail,
  isSiteDeleting,
  listSiteSessions,
  releaseSiteResourcesBeforeDelete,
  startHeadlessBuildTurn,
  stopHeadlessBuildTurn,
  unmarkSiteDeleting,
} from './server/agent-stream-runner.mjs';
import {
  materializeBlueprintIntoSite,
  readSiteBlueprint,
  saveSiteBlueprint,
  wrapUserTurnPrompt,
} from './server/blueprint-compiler.mjs';
import {
  deleteSiteAgentProvider,
  deployStandaloneSiteViaBridge,
  dispatchToDeployAgent,
  getBridgeContextSafe,
  getSiteAgentModels,
  injectSeedViaBridge,
  listDeployAgents,
  listDeployTools,
  runFreeTokenAction,
  selectSiteAgentModel,
  upsertSiteAgentProvider,
} from './server/bridge-client.mjs';
import { restoreSiteCheckpoint } from './server/checkpoint-manager.mjs';
import { auditSiteUiQuality, scanLaunchReadiness } from './server/design-audit.mjs';
import {
  listObjectProjectsSafe,
  readObjectProjectResearchSummary,
  syncSiteToObjectProject,
} from './server/object-bridge.mjs';
import { codeStamp, defaultPort, ensureHome, pidPath, portPath, ROOT } from './server/paths.mjs';
import {
  listSitePuckBlocks,
  listSitePuckPages,
  readDesignTokens,
  readSitePageAst,
  writeDesignTokens,
  writeSitePageAst,
} from './server/puck-store.mjs';
import { reapOrphanPreviewsOnBoot } from './server/preview-manager.mjs';
import {
  B2B_INDUSTRY_PRESETS,
  COLOR_PALETTE_PRESETS,
  MODULE_GROUPS,
  SITE_MODULES,
  SITE_TYPES,
  SUPPORTED_LOCALE_OPTIONS,
} from './server/site-catalog.mjs';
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
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function mimeType(file) {
  switch (extname(file).toLowerCase()) {
    case '.html': return 'text/html; charset=utf-8';
    case '.js':
    case '.mjs': return 'text/javascript; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.svg': return 'image/svg+xml';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.json': return 'application/json; charset=utf-8';
    default: return 'application/octet-stream';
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
  if (!/^https?:\/\//i.test(url) || process.env.CIZHENYU_NO_BROWSER_OPEN === '1') return;
  const [cmd, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => {});
  child.unref();
}

function openLocalFolder(folderPath) {
  const absPath = folderPath ? resolve(folderPath) : '';
  if (!absPath || !existsSync(absPath)) {
    throw new Error(`本地目录不存在: ${folderPath}`);
  }
  if (process.platform === 'win32') {
    const winPath = absPath.replace(/\//g, '\\');
    // NOTE: explorer.exe 是 GUI 进程，绝对不能传 windowsHide: true，否则资源管理器窗口会被系统隐藏无反应
    const child = spawn('explorer.exe', [winPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.on('error', () => {
      // 回退走 shell start，避免个别系统环境找不到 explorer.exe 导致无反应或未捕获异常崩溃
      const fallback = spawn('cmd.exe', ['/d', '/s', '/c', `start "" "${winPath}"`], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      fallback.on('error', () => {});
      fallback.unref();
    });
    child.unref();
    return;
  }
  const [cmd, args] = process.platform === 'darwin' ? ['open', [absPath]] : ['xdg-open', [absPath]];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
}

/** 自动注入建站核心工具 + 本机已安装就绪的参考站抓取与浏览器巡检 MCP */
async function resolveInjectableToolIds() {
  const desired = new Set(['webdesign', 'cmsmcp', 'crmmcp']);
  const optionalEnhancers = new Set(['firecrawl', 'crawl4ai', 'scrapling', 'stagehand']);
  const toolsRes = await listDeployTools();
  const installedIds = new Set();
  for (const t of toolsRes.tools || []) {
    if (t.installed) {
      installedIds.add(t.id);
      if (t.enabled && optionalEnhancers.has(t.id)) {
        desired.add(t.id);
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
    siteTypes: SITE_TYPES,
    moduleGroups: MODULE_GROUPS,
    modules: SITE_MODULES,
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
    sendJson(res, 200, { ok: true, service: 'cizhenyu-webdesign', pid: process.pid, codeStamp: STARTED_CODE_STAMP });
    return;
  }

  if (pathname === '/api/bootstrap' && method === 'GET') {
    const [ctx, agentsRes] = await Promise.all([getBridgeContextSafe(), listDeployAgents()]);
    const sitesInfo = listSites(ctx?.sitesDir || '');
    const objectProjects = listObjectProjectsSafe(ctx?.objectDir || '', ctx?.sitesDir || '');
    sendJson(res, 200, {
      ok: true,
      context: ctx,
      sitesRoot: sitesInfo.sitesRoot.replace(/\\/g, '/'),
      sites: sitesInfo.sites,
      objectProjects,
      agents: agentsRes.agents || [],
      catalog: getCatalogPayload(),
    });
    return;
  }

  if (pathname === '/api/agent-models' && method === 'GET') {
    const aid = parsedUrl.searchParams.get('agentId') || 'dsh_agent';
    const data = await getSiteAgentModels(aid);
    sendJson(res, 200, data);
    return;
  }

  if (pathname === '/api/agent-models/select' && method === 'POST') {
    const body = await readJsonBody(req);
    const data = await selectSiteAgentModel(body || {});
    sendJson(res, 200, data);
    return;
  }

  if (pathname === '/api/agent-models/provider' && method === 'POST') {
    const body = await readJsonBody(req);
    const data = await upsertSiteAgentProvider(body || {});
    sendJson(res, 200, data);
    return;
  }

  if (pathname === '/api/agent-models/provider' && method === 'DELETE') {
    const body = await readJsonBody(req);
    const data = await deleteSiteAgentProvider(body || {});
    sendJson(res, 200, data);
    return;
  }

  if (pathname === '/api/free-token/action' && method === 'POST') {
    const body = await readJsonBody(req);
    const data = await runFreeTokenAction(String(body?.action || 'start'));
    sendJson(res, 200, data);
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

  // 多会话删除路由：DELETE /api/sites/:siteKey/sessions/:sessionId（先强制停止活跃任务，再同步彻底清除底层 DSH / OpenCode 会话）
  const delSessMatch = pathname.match(/^\/api\/sites\/([a-zA-Z0-9-_]+)\/sessions\/([a-zA-Z0-9-_]+)$/);
  if (delSessMatch && method === 'DELETE') {
    const ctx = await getBridgeContextSafe();
    const detail = getSiteDetail(delSessMatch[1], ctx?.sitesDir || '');
    const out = await deleteSiteSession(detail.siteKey, detail.path, delSessMatch[2]);
    sendJson(res, 200, { ok: true, ...out });
    return;
  }

  const siteMatch = pathname.match(/^\/api\/sites\/([a-zA-Z0-9-_]+)(?:\/([a-z-/]+))?$/);
  if (siteMatch) {
    const siteKey = siteMatch[1];
    const subAction = siteMatch[2] || '';
    const ctx = await getBridgeContextSafe();
    const sitesDir = ctx?.sitesDir || '';
    const objectDir = ctx?.objectDir || '';

    if (!subAction && method === 'DELETE') {
      const detail = getSiteDetail(siteKey, sitesDir);
      try {
        await releaseSiteResourcesBeforeDelete(detail.siteKey, detail.path);
        sendJson(res, 200, { ok: true, ...(await deleteSiteProject(siteKey, sitesDir)) });
      } finally {
        unmarkSiteDeleting(detail.siteKey);
      }
      return;
    }

    if (subAction === 'workspace' && method === 'GET') {
      const site = getSiteDetail(siteKey, sitesDir);
      const blueprint = readSiteBlueprint(site.path, site.siteKey);
      const sessions = listSiteSessions(site.path);
      const activeTurn = getActiveTurnSnapshot(site.siteKey);
      const reqSessId = parsedUrl.searchParams.get('sessionId') || '';
      // Gemini 风格：用户未显式切换到已有历史对话且无活跃构建时，默认处于唯一“新对话”空白态
      const targetSessId = reqSessId || (activeTurn.running ? activeTurn.sessionId || '' : '');
      const activeSession = targetSessId ? getSiteSessionDetail(site.path, targetSessId) : null;
      sendJson(res, 200, {
        ok: true,
        site,
        blueprint,
        sessions,
        activeSessionId: activeSession?.id || null,
        messages: activeSession?.messages || [],
        activeTurn,
      });
      return;
    }

    if (subAction === 'stream' && method === 'GET') {
      if (isSiteDeleting(siteKey)) {
        sendJson(res, 410, { ok: false, error: '站点正在删除中' });
        return;
      }
      const site = getSiteDetail(siteKey, sitesDir);
      attachSiteSseClient(site.siteKey, site.path, req, res);
      return;
    }

    // 保存蓝图并同步生成 SKILL.md + 首轮提示词（供弹窗确认后填入对话框）
    if ((subAction === 'blueprint' || subAction === 'blueprint/generate') && method === 'POST') {
      const body = await readJsonBody(req);
      const site = refreshSiteInjectedAssets(siteKey, sitesDir);
      const objSummary = body?.linkedObjectProjectId
        ? readObjectProjectResearchSummary(body.linkedObjectProjectId, objectDir, sitesDir)
        : '';
      const generated = materializeBlueprintIntoSite(site.path, site.siteKey, body || {}, {
        objectContextSummary: objSummary,
        crmOrigin: ctx?.crm?.origin || '',
      });
      sendJson(res, 200, {
        ok: true,
        ...generated,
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
      const userMessage = String(body.prompt || '').trim();
      if (!userMessage) {
        sendJson(res, 400, { ok: false, error: '请输入构建或修改指令' });
        return;
      }

      // 只要执行了首次构建，即标记 hasBuiltOnce=true，后续打开项目永久默认进入构建与预览工作台
      const existingBp = readSiteBlueprint(detail.path, detail.siteKey);
      const updatedBp = saveSiteBlueprint(detail.path, detail.siteKey, {
        topic: existingBp.topic || userMessage.slice(0, 120),
        hasBuiltOnce: true,
      });

      const compiledPrompt = wrapUserTurnPrompt({
        siteKey: detail.siteKey,
        userMessage,
        activePreviewPath: String(body.activePreviewPath || ''),
        pickedElement: body.pickedElement || null,
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
      });

      const toolIds = await resolveInjectableToolIds();
      const agentId = String(body.agentId || 'dsh_agent').trim();

      if (detail.installStatus === 'ready' && !detail.preview?.running) {
        void startSitePreview(detail.siteKey, sitesDir).catch(() => {});
      }

      const started = await startHeadlessBuildTurn({
        siteKey: detail.siteKey,
        siteDir: detail.path,
        sessionId: String(body.sessionId || '').trim() || undefined,
        agentId,
        modelProvider: String(body.modelProvider || '').trim() || undefined,
        modelId: String(body.modelId || '').trim() || undefined,
        displayPrompt: userMessage,
        compiledPrompt,
        toolIds,
        skillDirs: [join(ROOT, 'skills')],
      });

      sendJson(res, 200, {
        ok: true,
        ...started,
        sessions: listSiteSessions(detail.path),
        blueprint: updatedBp,
      });
      return;
    }

    if (subAction === 'build-stop' && method === 'POST') {
      sendJson(res, 200, await stopHeadlessBuildTurn(siteKey));
      return;
    }

    if (subAction === 'checkpoint/restore' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const restored = restoreSiteCheckpoint(detail.path, body.hash);
      sendJson(res, 200, restored);
      return;
    }

    if (subAction === 'puck-pages' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const pageKey = parsedUrl.searchParams.get('pageKey') || '';
      const locale = parsedUrl.searchParams.get('locale') || detail.defaultLocale || 'en-US';
      if (pageKey) {
        sendJson(res, 200, { ok: true, page: readSitePageAst(detail.path, pageKey, locale) });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        pages: listSitePuckPages(detail.path),
        blocks: listSitePuckBlocks(detail.path),
        designTokens: readDesignTokens(detail.path),
      });
      return;
    }

    if (subAction === 'puck-pages' && method === 'PUT') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const saved = writeSitePageAst(
        detail.path,
        body.pageKey || 'home',
        body.locale || detail.defaultLocale || 'en-US',
        body.data,
        body.route || '',
      );
      sendJson(res, 200, saved);
      return;
    }

    if (subAction === 'design-tokens' && method === 'PUT') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const tokens = writeDesignTokens(detail.path, body || {});
      sendJson(res, 200, { ok: true, designTokens: tokens });
      return;
    }

    if (subAction === 'audit' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const seoGeo = auditSiteSeoGeo(siteKey, sitesDir);
      const uiQuality = auditSiteUiQuality(detail.path, detail.siteKey);
      const cmsContract = inspectSiteCmsContract(siteKey, sitesDir);
      const launchReadiness = scanLaunchReadiness(detail.path, detail.siteKey);
      sendJson(res, 200, { ok: true, seoGeo, uiQuality, cmsContract, launchReadiness });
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
      if (preview?.url && body?.openBrowser === true) openExternalUrl(preview.url);
      sendJson(res, 200, { ok: true, preview });
      return;
    }

    if (subAction === 'preview-stop' && method === 'POST') {
      sendJson(res, 200, { ok: true, preview: stopSitePreview(siteKey) });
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

    if (subAction === 'sync-object' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const synced = syncSiteToObjectProject(
        {
          siteKey: detail.siteKey,
          displayName: detail.displayName,
          siteOrigin: body.siteOrigin || '',
          cmsLinked: detail.dataSource === 'cms',
        },
        objectDir,
        sitesDir,
      );
      sendJson(res, 200, synced);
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
      let objectSync = null;
      if (body.syncObject !== false) {
        try {
          objectSync = syncSiteToObjectProject(
            {
              siteKey: detail.siteKey,
              displayName: detail.displayName,
              siteOrigin: deployed?.url || (body.domain ? `https://${body.domain}` : ''),
              cmsLinked: detail.dataSource === 'cms',
            },
            objectDir,
            sitesDir,
          );
        } catch {
          // 运营项目孵化失败不影响已成功的部署结果
        }
      }
      sendJson(res, 200, { ok: true, build: built, deploy: deployed, objectSync });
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
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: message });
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
