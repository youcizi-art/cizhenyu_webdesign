#!/usr/bin/env node
/**
 * WebDesign Studio v2 本机服务 (:20190)：
 * - 多站点类型蓝图编译（同步生成 SKILL.md 与首轮提示词供用户确认）；
 * - 多会话无头 Agent 调度（dsh RPC / opencode CLI）+ SSE 实时流 + 工作区文件快照一键回退；
 * - 审美/SEO/假数据四维体检 + sites↔object 运营闭环同步。
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  renameSiteSession,
  startHeadlessBuildTurn,
  stopHeadlessBuildTurn,
  unmarkSiteDeleting,
} from './server/agent-stream-runner.mjs';
import { resolveMemberAuthOrigin } from './server/member-auth-origin.mjs';
import {
  materializeBlueprintIntoSite,
  readSiteBlueprint,
  saveSiteBlueprint,
  normalizePipelineMode,
  resolveTurnKind,
  shouldInjectSkillDirs,
  wrapUserTurnPrompt,
} from './server/blueprint-compiler.mjs';
import {
  bootstrapSiteViaBridge,
  deployStandaloneSiteViaBridge,
  dispatchToDeployAgent,
  executeSiteAgentCommand,
  getBridgeContextSafe,
  injectSeedViaBridge,
  listDeployAgents,
  listDeployTools,
  listSiteAgentModels,
  navigateDeployUi,
} from './server/bridge-client.mjs';
import {
  attachDeployCacheFields,
  ensureCacheRulesAfterDeploy,
} from './server/cf-html-cache.mjs';
import {
  ensureCrmWidgetPreviewBinding,
  listCrmSites,
  registerCrmHostnameAfterDeploy,
  resolvePublishHostname,
} from './server/crm-client.mjs';
import { getSiteCheckpointDiff, restoreSiteCheckpoint } from './server/checkpoint-manager.mjs';
import {
  auditSiteCmsReadiness,
  auditSiteUiQuality,
  buildUiCraftReport,
  scanLaunchReadiness,
} from './server/design-audit.mjs';
import {
  listObjectProjectsSafe,
  readObjectProjectResearchSummary,
  syncSiteToObjectProject,
} from './server/object-bridge.mjs';
import { codeStamp, defaultPort, ensureHome, pidPath, portPath, ROOT } from './server/paths.mjs';
import {
  resolveLatestEngineSessionId,
  syncNativeSessionsIntoStore,
} from './server/native-session-sync.mjs';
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
  cancelSiteNpmInstall,
  createSiteProject,
  deleteSiteProject,
  extractCollectionsFromContractTs,
  getSiteDetail,
  getSiteInstallLog,
  inspectSiteCmsContract,
  listSites,
  persistCollectionsContract,
  reconcileCollectionsWithSeed,
  refreshSiteInjectedAssets,
  reinstallSiteTemplate,
  relocateStagedSiteLogo,
  removeMaterialDoc,
  removeSiteLogo,
  resolveStagedLogoAbsPath,
  saveUploadedSiteAsset,
  setSiteDataSource,
  startSitePreview,
  stopAllPreviews,
  stopSitePreview,
  switchSiteContentMode,
  triggerSiteNpmInstall,
} from './server/site-manager.mjs';
import { getAllVisualRecipes, resolveTemplateForSiteType } from './server/template-registry.mjs';
import {
  FONT_PAIRING_PRESETS,
  LAYOUT_VARIANCE_PRESETS,
  PHOTO_TREATMENT_PRESETS,
  SURFACE_MODE_PRESETS,
  SURFACE_TEXTURE_PRESETS,
} from './server/visual-system.mjs';
import { listStylePacks } from './server/style-packs.mjs';
import { dealOpenPhotos, searchOpenPhotos } from './server/photo-library.mjs';

ensureHome();
writeFileSync(pidPath(), String(process.pid), 'utf8');
reapOrphanPreviewsOnBoot();
const STARTED_CODE_STAMP = codeStamp();
/** 业务资料上限 15MB 原文 ≈ base64 约 20MB，再留余量 */
const MAX_BODY_BYTES = 22 * 1024 * 1024;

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
    case '.gif': return 'image/gif';
    case '.webp': return 'image/webp';
    case '.bmp': return 'image/bmp';
    case '.avif': return 'image/avif';
    case '.ico': return 'image/x-icon';
    case '.mp4': return 'video/mp4';
    case '.webm': return 'video/webm';
    case '.mp3': return 'audio/mpeg';
    case '.wav': return 'audio/wav';
    case '.pdf': return 'application/pdf';
    case '.zip': return 'application/zip';
    case '.json': return 'application/json; charset=utf-8';
    case '.txt':
    case '.md':
    case '.csv': return 'text/plain; charset=utf-8';
    default: return 'application/octet-stream';
  }
}

/**
 * 在站点目录内解析可安全读取的资源路径（防穿越；兼容 public/、uploads、绝对路径落入站点根）。
 */
function resolveSiteAssetFile(siteDir, rawPath) {
  const siteRoot = normalize(resolve(siteDir));
  let cleaned = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^file:\/\/\/?/i, '');
  if (!cleaned || cleaned.includes('\0')) return null;

  // Windows 绝对路径：仅当落在站点根内时接受
  if (/^[A-Za-z]:\//.test(cleaned) || cleaned.startsWith('//')) {
    const abs = normalize(resolve(cleaned));
    if (!abs.startsWith(siteRoot)) return null;
    return existsSync(abs) ? abs : null;
  }

  cleaned = cleaned.replace(/^(\.\/)+/, '').replace(/^\/+/, '');
  if (!cleaned || cleaned.split('/').some((p) => p === '..')) return null;

  const candidates = [
    join(siteRoot, cleaned),
    join(siteRoot, 'public', cleaned),
    join(siteRoot, 'seed', 'media', cleaned.replace(/^media\//, '')),
  ];
  // /logo.png 一类预览根路径：再试 public 根文件名
  const baseName = cleaned.split('/').pop();
  if (baseName && baseName !== cleaned) {
    candidates.push(join(siteRoot, 'public', baseName));
  }

  for (const candidate of candidates) {
    const abs = normalize(resolve(candidate));
    if (!abs.startsWith(siteRoot)) continue;
    if (existsSync(abs)) return abs;
  }
  return null;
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

/**
 * 勾选 CRM 挂件时：绑定/创建 CRM 站 + 登记 loopback，供 Studio 预览注入 siteId。
 */
async function buildCrmMaterializeContext(siteDetail, blueprintPatch, ctx) {
  const patch = blueprintPatch && typeof blueprintPatch === 'object' ? blueprintPatch : {};
  const wantCrm = Object.prototype.hasOwnProperty.call(patch, 'enableCrmWidget')
    ? Boolean(patch.enableCrmWidget)
    : Boolean(siteDetail?.enableCrmWidget);
  const fallbackOrigin = String(ctx?.crm?.origin || siteDetail?.crmWidget?.origin || '').trim();
  const existingSiteId = String(siteDetail?.crmWidget?.siteId || '').trim();

  if (!wantCrm) {
    return {
      crmOrigin: fallbackOrigin,
      crmSiteId: existingSiteId,
      crmPreview: null,
    };
  }

  const bind = await ensureCrmWidgetPreviewBinding({
    siteKey: siteDetail?.siteKey || '',
    displayName: siteDetail?.displayName || siteDetail?.siteKey || '',
    existingSiteId,
    fallbackOrigin,
  });

  if (!bind.ok) {
    return {
      crmOrigin: fallbackOrigin,
      crmSiteId: existingSiteId,
      crmPreview: bind,
    };
  }

  return {
    crmOrigin: bind.origin || fallbackOrigin,
    crmSiteId: bind.siteId || existingSiteId,
    crmPreview: bind,
  };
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
    siteTypes: SITE_TYPES.map((st) => {
      const tpl = resolveTemplateForSiteType(st.id);
      return {
        ...st,
        templateDir: tpl.templateDirName,
        hasDedicatedTemplate: tpl.hasDedicatedTemplate,
      };
    }),
    moduleGroups: MODULE_GROUPS,
    modules: SITE_MODULES,
    industries: B2B_INDUSTRY_PRESETS,
    palettes: COLOR_PALETTE_PRESETS,
    locales: SUPPORTED_LOCALE_OPTIONS,
    fontPairings: FONT_PAIRING_PRESETS,
    surfaceTextures: SURFACE_TEXTURE_PRESETS,
    surfaceModes: SURFACE_MODE_PRESETS,
    layoutVariances: LAYOUT_VARIANCE_PRESETS,
    photoTreatments: PHOTO_TREATMENT_PRESETS,
    stylePacks: listStylePacks(),
    templates: getAllVisualRecipes().map(({ agentDesignPrompt: _omit1, agentPromptEn: _omit2, ...pub }) => pub),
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

  // 轻量刷新：与顶栏同源的 CMS/CRM/CF 登录态（打开交付向导时强制拉一次）
  if (pathname === '/api/context' && method === 'GET') {
    const projectId = String(parsedUrl.searchParams.get('projectId') || '').trim();
    const ctx = await getBridgeContextSafe(projectId);
    sendJson(res, 200, { ok: true, context: ctx });
    return;
  }

  if (pathname === '/api/crm/sites' && method === 'GET') {
    try {
      const ctx = await getBridgeContextSafe();
      const listed = await listCrmSites(ctx?.crm?.origin || '');
      sendJson(res, 200, { ok: true, ...listed, crmLoggedIn: true });
    } catch (err) {
      sendJson(res, 200, {
        ok: false,
        crmLoggedIn: false,
        count: 0,
        sites: [],
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (pathname === '/api/agent-models' && method === 'GET') {
    const agentId = String(parsedUrl.searchParams.get('agentId') || 'dsh_agent').trim();
    try {
      const catalog = await listSiteAgentModels(agentId);
      sendJson(res, 200, { ok: true, ...(catalog && typeof catalog === 'object' ? catalog : {}) });
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        groups: [],
        default: null,
      });
    }
    return;
  }

  if (pathname === '/api/visual/photos' && method === 'GET') {
    const industryId = String(parsedUrl.searchParams.get('industryId') || '').trim();
    const siteType = String(parsedUrl.searchParams.get('siteType') || 'b2b').trim();
    const query = String(parsedUrl.searchParams.get('q') || '').trim();
    const limit = Math.min(12, Math.max(1, Number(parsedUrl.searchParams.get('limit') || 6)));
    sendJson(res, 200, {
      ok: true,
      photos: searchOpenPhotos({ industryId, siteType, query, limit }),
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

  if (pathname === '/api/navigate-deploy' && method === 'POST') {
    const body = await readJsonBody(req);
    try {
      const result = await navigateDeployUi({
        nav: String(body?.nav || 'resources').trim() || 'resources',
        tab: String(body?.tab || '').trim() || undefined,
      });
      sendJson(res, 200, { ok: true, ...(result && typeof result === 'object' ? result : {}) });
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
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
      // 将原生 DSH/OpenCode 同工作区对话同步进项目会话列表
      try {
        syncNativeSessionsIntoStore(site.path);
      } catch {
        // 原生存储不可读时不阻断工作台
      }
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

    // 保存蓝图并同步生成 SKILL.md + 首轮提示词（已拉取模板的站点锁定 siteType，其余配置均可修改）
    if ((subAction === 'blueprint' || subAction === 'blueprint/generate') && method === 'POST') {
      const body = await readJsonBody(req);
      const site = refreshSiteInjectedAssets(siteKey, sitesDir);
      const objSummary = body?.linkedObjectProjectId
        ? readObjectProjectResearchSummary(body.linkedObjectProjectId, objectDir, sitesDir)
        : '';
      const crmCtx = await buildCrmMaterializeContext(site, body || {}, ctx);
      const memberOrigin = resolveMemberAuthOrigin(
        String(ctx?.cms?.origin || '').trim(),
        String(site?.memberAuthWidget?.origin || '').trim(),
      );
      const generated = materializeBlueprintIntoSite(site.path, site.siteKey, body || {}, {
        objectContextSummary: objSummary,
        crmOrigin: crmCtx.crmOrigin,
        crmSiteId: crmCtx.crmSiteId,
        memberOrigin,
      });
      sendJson(res, 200, {
        ok: true,
        ...generated,
        site: getSiteDetail(siteKey, sitesDir),
        ...(crmCtx.crmPreview && !crmCtx.crmPreview.ok
          ? { crmPreviewWarning: crmCtx.crmPreview.error || 'CRM 预览绑定失败' }
          : {}),
      });
      return;
    }

    // 工作台轻量更新蓝图开关（部件勾选等），并 rematerialize site.config
    if (subAction === 'blueprint' && method === 'PATCH') {
      const body = await readJsonBody(req);
      const site = refreshSiteInjectedAssets(siteKey, sitesDir);
      const crmCtx = await buildCrmMaterializeContext(site, body || {}, ctx);
      const memberOrigin = resolveMemberAuthOrigin(
        String(ctx?.cms?.origin || '').trim(),
        String(site?.memberAuthWidget?.origin || '').trim(),
      );
      const generated = materializeBlueprintIntoSite(site.path, site.siteKey, body || {}, {
        objectContextSummary: '',
        crmOrigin: crmCtx.crmOrigin,
        crmSiteId: crmCtx.crmSiteId,
        memberOrigin,
      });
      const warnings = [];
      if (Boolean(body?.enableCrmWidget) && crmCtx.crmPreview && !crmCtx.crmPreview.ok) {
        warnings.push(
          crmCtx.crmPreview.error ||
            'CRM 预览绑定失败：请先在 Deploy 登录 CRM，否则预览页挂件不会显示',
        );
      }
      if (
        Boolean(body?.enableMemberAuthWidget) &&
        !resolveMemberAuthOrigin(String(ctx?.cms?.origin || '').trim(), memberOrigin)
      ) {
        warnings.push('会员登录态挂件已启用，但未解析到会员域：请先在顶栏登录 CMS');
      }
      sendJson(res, 200, {
        ok: true,
        blueprint: generated.blueprint,
        site: getSiteDetail(siteKey, sitesDir),
        ...(warnings[0] ? { crmPreviewWarning: warnings[0] } : {}),
        ...(warnings.length ? { widgetWarnings: warnings } : {}),
      });
      return;
    }

    if (subAction === 'upload' && method === 'POST') {
      const body = await readJsonBody(req);
      const uploaded = await saveUploadedSiteAsset(siteKey, body || {}, sitesDir);
      // 仅站点已落盘时写蓝图；暂存项由前端临时蓝图持有，建站时再迁入
      if (uploaded.kind === 'logo' && !uploaded.staged) {
        const site = getSiteDetail(siteKey, sitesDir);
        saveSiteBlueprint(site.path, site.siteKey, { logoPath: uploaded.relPath });
      }
      if (uploaded.kind === 'material' && !uploaded.staged) {
        const current = getSiteDetail(siteKey, sitesDir);
        const existingBp = readSiteBlueprint(current.path, current.siteKey);
        const nextDocs = [
          ...(Array.isArray(existingBp.materialDocs) ? existingBp.materialDocs : []).filter(
            (d) => d && d.id !== uploaded.id,
          ),
          {
            id: uploaded.id,
            name: uploaded.name,
            relPath: uploaded.relPath,
            mdRelPath: uploaded.mdRelPath,
            status: uploaded.status || 'ok',
            error: uploaded.error || '',
            chars: uploaded.chars || 0,
          },
        ];
        const nextMode =
          existingBp.contentSourceMode === 'agent' && nextDocs.length
            ? 'materials'
            : existingBp.contentSourceMode || 'materials';
        saveSiteBlueprint(current.path, current.siteKey, {
          materialDocs: nextDocs,
          contentSourceMode: nextMode,
        });
      }
      sendJson(res, 200, uploaded);
      return;
    }

    if (subAction === 'material' && method === 'DELETE') {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const materialId = url.searchParams.get('id') || '';
      const removed = removeMaterialDoc(siteKey, materialId, sitesDir);
      sendJson(res, 200, removed);
      return;
    }

    if (subAction === 'logo' && method === 'DELETE') {
      const removed = removeSiteLogo(siteKey, sitesDir);
      sendJson(res, 200, removed);
      return;
    }

    // 建站前暂存 Logo 预览
    if (subAction === 'staged-logo' && method === 'GET') {
      const abs = resolveStagedLogoAbsPath(siteKey, sitesDir);
      if (!abs) {
        sendJson(res, 404, { ok: false, error: '暂存 Logo 不存在' });
        return;
      }
      const buf = readFileSync(abs);
      res.writeHead(200, {
        'Content-Type': mimeType(abs),
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'private, max-age=30',
        'Content-Length': String(buf.length),
      });
      res.end(buf);
      return;
    }

    // 向导修改站点标识时迁移暂存 Logo 目录
    if (subAction === 'staged-logo/relocate' && method === 'POST') {
      const body = await readJsonBody(req);
      const moved = relocateStagedSiteLogo(body?.fromKey || '', siteKey, sitesDir);
      sendJson(res, 200, moved);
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

      const skipInstallGate = body?.skipInstallGate === true;
      // 常规构建：必须等依赖就绪；显式 skip（如「请 Agent 修安装」）可在 error/cancelled 时放行
      if (detail.installStatus !== 'ready' && !skipInstallGate) {
        sendJson(res, 409, {
          ok: false,
          error:
            detail.installStatus === 'installing'
              ? '站点依赖仍在安装中，请等待安装完成（或取消后重试）后再启动 Agent。'
              : detail.installStatus === 'error'
                ? `站点依赖安装异常：${detail.installError || '请先在右侧终端重试，或点「请 Agent 修复」'}。`
                : '站点依赖尚未就绪，请先完成 npm install 后再启动 Agent。',
          installStatus: detail.installStatus,
          installError: detail.installError || null,
        });
        return;
      }
      if (detail.installStatus === 'installing' && skipInstallGate) {
        sendJson(res, 409, {
          ok: false,
          error: '依赖安装仍在进行，请先取消安装再让 Agent 修复。',
          installStatus: detail.installStatus,
        });
        return;
      }

      // 只要执行了首次构建，即标记 hasBuiltOnce=true，后续打开项目永久默认进入构建与预览工作台
      const existingBp = readSiteBlueprint(detail.path, detail.siteKey);
      const updatedBp = saveSiteBlueprint(detail.path, detail.siteKey, {
        topic: existingBp.topic || userMessage.slice(0, 120),
        hasBuiltOnce: true,
      });

      const pipelineMode = normalizePipelineMode(body.pipelineMode);
      let turnKind = resolveTurnKind(body.turnKind, pipelineMode);
      // Slash/quick「全站体检」等即使用户停在 auto，也按显式 full 意图处理
      if (
        turnKind === 'pass_through' &&
        /按完整链路|完整链路运行|npx\s+astro\s+check[\s\S]*webdesign_audit_/i.test(userMessage)
      ) {
        turnKind = 'user_full';
      }
      const compiledPrompt = wrapUserTurnPrompt({
        siteKey: detail.siteKey,
        userMessage,
        activePreviewPath: String(body.activePreviewPath || ''),
        pickedElement: body.pickedElement || null,
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
        replyLocale: String(body.replyLocale || '').trim(),
        pipelineMode,
        dataSource: detail.dataSource === 'cms' ? 'cms' : 'mock',
        turnKind,
      });

      const toolIds = await resolveInjectableToolIds();
      const agentId = String(body.agentId || 'dsh_agent').trim();

      if (detail.installStatus === 'ready' && !detail.preview?.running) {
        try {
          await startSitePreview(detail.siteKey, sitesDir);
        } catch (err) {
          sendJson(res, 409, {
            ok: false,
            error: `预览服务未能启动，已暂缓 Agent：${err instanceof Error ? err.message : String(err)}`,
            installStatus: detail.installStatus,
          });
          return;
        }
      }

      const started = await startHeadlessBuildTurn({
        siteKey: detail.siteKey,
        siteDir: detail.path,
        sessionId: String(body.sessionId || '').trim() || undefined,
        agentId,
        modelProvider: String(body.modelProvider || '').trim() || undefined,
        modelId: String(body.modelId || '').trim() || undefined,
        reasoningEffort: String(body.reasoningEffort || '').trim() || undefined,
        displayPrompt: userMessage,
        compiledPrompt,
        pipelineMode,
        toolIds,
        // pass_through: discover skills via site workspace like native UI; inject only blueprint/full
        skillDirs: shouldInjectSkillDirs(turnKind) ? [join(ROOT, 'skills')] : undefined,
      });

      sendJson(res, 200, {
        ok: true,
        ...started,
        pipelineMode,
        turnKind,
        sessions: listSiteSessions(detail.path),
        blueprint: updatedBp,
        site: getSiteDetail(siteKey, sitesDir),
      });
      return;
    }

    if (subAction === 'build-stop' && method === 'POST') {
      sendJson(res, 200, await stopHeadlessBuildTurn(siteKey));
      return;
    }

    // 会话命令：DSH 真命令面 / OpenCode 返回 degrade 由前端降级 prompt
    if (subAction === 'session-command' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const chatSessionId = String(body.sessionId || '').trim();
      const agentId = String(body.agentId || 'dsh_agent').trim() || 'dsh_agent';
      const kind = String(body.kind || '').trim().toLowerCase();
      if (!chatSessionId) {
        sendJson(res, 400, { ok: false, error: '缺少 sessionId' });
        return;
      }
      if (!['compact', 'goal', 'plan', 'permission'].includes(kind)) {
        sendJson(res, 400, { ok: false, error: 'kind 须为 compact|goal|plan|permission' });
        return;
      }
      const sess = getSiteSessionDetail(detail.path, chatSessionId);
      if (!sess) {
        sendJson(res, 404, { ok: false, error: '会话不存在' });
        return;
      }
      const engineSessionId = String(sess.agentSessionByEngine?.[agentId] || '').trim();
      if (!engineSessionId) {
        sendJson(res, 409, {
          ok: false,
          error: '底层引擎会话尚未绑定，请先发送一条消息后再使用会话命令',
        });
        return;
      }
      try {
        const result = await executeSiteAgentCommand({
          agentId,
          sessionId: engineSessionId,
          kind,
          goalText: String(body.goalText || ''),
          permissionPreset: String(body.permissionPreset || ''),
        });
        // OpenCode 等无命令面：HTTP 仍 200，ok=true + degrade，避免前端 apiJson 误抛；由宿主发降级 prompt
        if (result?.degrade || result?.unsupported) {
          sendJson(res, 200, {
            ok: true,
            degrade: true,
            unsupported: true,
            agentId,
            kind,
            chatSessionId,
            engineSessionId,
            error: result?.error || null,
          });
          return;
        }
        sendJson(res, 200, {
          ok: Boolean(result?.ok !== false),
          ...result,
          chatSessionId,
          engineSessionId,
        });
      } catch (err) {
        sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    if (subAction === 'checkpoint/restore' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const checkpointId = String(body.id || body.hash || '').trim();
      const restored = restoreSiteCheckpoint(detail.path, checkpointId);
      sendJson(res, 200, restored);
      return;
    }

    if (subAction === 'checkpoint/diff' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const hash = String(
        parsedUrl.searchParams.get('id') || parsedUrl.searchParams.get('hash') || '',
      ).trim();
      const baseId = String(parsedUrl.searchParams.get('base') || '').trim() || null;
      const diff = getSiteCheckpointDiff(detail.path, hash, baseId);
      sendJson(res, 200, diff);
      return;
    }

    if (subAction.startsWith('sessions/') && method === 'PATCH') {
      const sessionId = decodeURIComponent(subAction.slice('sessions/'.length));
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const renamed = renameSiteSession(detail.path, sessionId, body?.title);
      sendJson(res, 200, renamed);
      return;
    }

    if (subAction === 'files' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const q = String(parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
      const skip = new Set(['node_modules', '.git', '.astro', 'dist', '.wrangler', '.webdesign']);
      const files = [];
      const walk = (dir, prefix = '', depth = 0) => {
        if (depth > 5 || files.length >= 200) return;
        let entries = [];
        try {
          entries = readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of entries) {
          if (skip.has(e.name)) continue;
          const rel = prefix ? `${prefix}/${e.name}` : e.name;
          if (e.isDirectory()) {
            walk(join(dir, e.name), rel, depth + 1);
          } else if (e.isFile()) {
            if (!q || rel.toLowerCase().includes(q)) {
              files.push({ path: rel });
              if (files.length >= 200) return;
            }
          }
        }
      };
      walk(detail.path);
      sendJson(res, 200, { ok: true, files: files.slice(0, 40) });
      return;
    }

    // 会话消息内图片/附件预览与下载（工作区相对路径 → 可读字节流）
    if (subAction === 'asset' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const rel = String(parsedUrl.searchParams.get('path') || '').trim();
      const asDownload = parsedUrl.searchParams.get('download') === '1';
      const abs = resolveSiteAssetFile(detail.path, rel);
      if (!abs) {
        sendJson(res, 404, { ok: false, error: '资源不存在或路径非法' });
        return;
      }
      const buf = readFileSync(abs);
      const name = abs.split(/[\\/]/).pop() || 'file';
      const headers = {
        'Content-Type': mimeType(abs),
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'private, max-age=60',
        'Content-Length': String(buf.length),
      };
      if (asDownload) {
        headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
      }
      res.writeHead(200, headers);
      res.end(buf);
      return;
    }

    if ((subAction === 'inline-edit' || subAction === 'inline-upload-image') && method === 'POST') {
      sendJson(res, 410, {
        ok: false,
        error:
          '预览内在线修改已下线：请点选元素后选择「改文案 / 调布局 / 调样式 / 其它」，由 Agent 改源码与数据。',
      });
      return;
    }

    if (subAction === 'audit' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const seoGeo = auditSiteSeoGeo(siteKey, sitesDir);
      const uiQuality = auditSiteUiQuality(detail.path, detail.siteKey);
      const uiCraft = buildUiCraftReport(uiQuality);
      const cmsContract = inspectSiteCmsContract(siteKey, sitesDir);
      const cmsReadiness = auditSiteCmsReadiness(detail.path, detail.siteKey);
      const launchReadiness = scanLaunchReadiness(detail.path, detail.siteKey);
      sendJson(res, 200, {
        ok: true,
        seoGeo,
        uiQuality: { ...uiQuality, craftReport: uiCraft },
        cmsContract,
        cmsReadiness,
        launchReadiness,
      });
      return;
    }

    if (subAction === 'install' && method === 'POST') {
      triggerSiteNpmInstall(siteKey, sitesDir);
      sendJson(res, 200, { ok: true, site: getSiteDetail(siteKey, sitesDir) });
      return;
    }

    if (subAction === 'install-cancel' && method === 'POST') {
      const out = cancelSiteNpmInstall(siteKey);
      sendJson(res, 200, { ...out, site: getSiteDetail(siteKey, sitesDir) });
      return;
    }

    if (subAction === 'install-log' && method === 'GET') {
      sendJson(res, 200, {
        ...getSiteInstallLog(siteKey),
        site: getSiteDetail(siteKey, sitesDir),
      });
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

    // 内容模式：local（seed）↔ live（CMS 直连）；写目标跟随模式
    if (
      (subAction === 'data-source' || subAction === 'content-mode') &&
      method === 'POST'
    ) {
      const body = await readJsonBody(req).catch(() => ({}));
      const modeRaw =
        body.mode || body.contentMode || body.dataSource || body.data_source || '';
      try {
        const result = await switchSiteContentMode(siteKey, modeRaw, sitesDir, {
          restartPreview: body.restartPreview !== false,
        });
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    if (subAction === 'inject-seed' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const cmsOrigin = String(body.cmsOrigin || ctx?.cms?.origin || '').trim();
      // Seed 有、契约无的集合（如 ui_strings）先补建表，避免 Deploy「缺失集合」阻断
      const baseCols = extractCollectionsFromContractTs(detail.path);
      const reconciled = reconcileCollectionsWithSeed(detail.path, baseCols);
      let bootstrapMissing = null;
      if (reconciled.added.length) {
        persistCollectionsContract(detail.path, reconciled.collections);
        if (cmsOrigin) {
          bootstrapMissing = await bootstrapSiteViaBridge({
            siteKey: detail.namespace,
            displayName: detail.displayName,
            cmsOrigin,
            siteOrigin: body.siteOrigin || '',
            skipExisting: true,
            clearRebuild: false,
            locales: detail.locales || [],
            defaultLocale: detail.defaultLocale || '',
            collections: reconciled.collections,
          });
        }
      }
      const result = await injectSeedViaBridge({
        siteKey: detail.namespace,
        seedDir: join(detail.path, 'seed'),
        cmsOrigin,
        skipExisting: Boolean(body.skipExisting),
      });
      const site = setSiteDataSource(siteKey, 'cms', sitesDir);
      sendJson(res, 200, {
        ok: true,
        result,
        site,
        reconciledCollections: reconciled.added,
        bootstrapMissing,
      });
      return;
    }

    if (subAction === 'handoff' && method === 'GET') {
      const detail = getSiteDetail(siteKey, sitesDir);
      const handoffPath = join(detail.path, '.webdesign', 'deploy-handoff.json');
      let handoff = null;
      if (existsSync(handoffPath)) {
        try {
          handoff = JSON.parse(readFileSync(handoffPath, 'utf8'));
        } catch {
          handoff = null;
        }
      }
      sendJson(res, 200, { ok: true, handoff, path: handoffPath.replace(/\\/g, '/') });
      return;
    }

    if (subAction === 'bootstrap-cms' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const baseCollections = extractCollectionsFromContractTs(detail.path);
      const reconciled = reconcileCollectionsWithSeed(detail.path, baseCollections);
      const collections = reconciled.collections;
      if (!collections.length) {
        sendJson(res, 400, {
          ok: false,
          error: '未找到 collections.contract.ts 或契约为空，请先完成蓝图生成',
        });
        return;
      }
      if (reconciled.added.length) {
        persistCollectionsContract(detail.path, collections);
      }
      const handoffPath = join(detail.path, '.webdesign', 'deploy-handoff.json');
      let handoff = null;
      if (existsSync(handoffPath)) {
        try {
          handoff = JSON.parse(readFileSync(handoffPath, 'utf8'));
        } catch {
          handoff = null;
        }
      }
      const cmsOrigin = String(
        body.cmsOrigin || handoff?.cmsOrigin || ctx?.cms?.origin || '',
      ).trim();
      if (!cmsOrigin) {
        sendJson(res, 400, {
          ok: false,
          error: '未检测到 CMS 地址，请先在顶栏完成 CMS 登录后再建表',
        });
        return;
      }
      const result = await bootstrapSiteViaBridge({
        siteKey: detail.namespace,
        displayName: detail.displayName,
        cmsOrigin,
        siteOrigin: body.siteOrigin || (handoff?.primaryHost ? `https://${handoff.primaryHost}` : ''),
        skipExisting: body.skipExisting !== false,
        clearRebuild: Boolean(body.clearRebuild ?? handoff?.clearRebuild),
        locales: detail.locales || [],
        defaultLocale: detail.defaultLocale || '',
        collections,
      });
      const site = setSiteDataSource(siteKey, 'cms', sitesDir);
      sendJson(res, 200, { ok: true, result, site });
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
      let detail = getSiteDetail(siteKey, sitesDir);
      const handoffPath = join(detail.path, '.webdesign', 'deploy-handoff.json');
      let handoff = null;
      if (existsSync(handoffPath)) {
        try {
          handoff = JSON.parse(readFileSync(handoffPath, 'utf8'));
        } catch {
          handoff = null;
        }
      }
      const domain = String(body.domain || handoff?.primaryHost || '').trim();
      const hostnames = Array.isArray(body.hostnames)
        ? body.hostnames.map((h) => String(h || '').trim()).filter(Boolean)
        : Array.isArray(handoff?.hostnames)
          ? handoff.hostnames
          : domain
            ? [domain]
            : [];
      const projectName = String(
        body.projectName || handoff?.projectName || `site-${detail.siteKey}`,
      ).trim();
      const publishMode = String(body.publishMode || '').trim() === 'static' ? 'static' : 'cms';
      // create=新建（可改配置）；update=更新（沿用域名/项目，CMS 数据只增不覆盖）
      const deployMode =
        String(body.deployMode || body.mode || handoff?.mode || '').trim() === 'update'
          ? 'update'
          : 'create';
      const cmsOriginLoggedIn = String(
        body.cmsOrigin || handoff?.cmsOrigin || ctx?.cms?.origin || '',
      ).trim();
      // CMS 发布必须有 origin；static 也可带上（仅用于 FrontendSite 白名单登记）
      const cmsOrigin = publishMode === 'static' ? '' : cmsOriginLoggedIn;
      // 新建+清空重构：purge 本站 ns 后重建；新建+覆盖：不清空但 seed/策略可覆盖；更新：跳过已有行
      const clearRebuild =
        publishMode === 'cms' &&
        deployMode === 'create' &&
        Boolean(
          body.clearRebuild != null ? body.clearRebuild : handoff?.clearRebuild,
        );
      const skipExistingSeed =
        publishMode === 'cms' &&
        (deployMode === 'update' ||
          body.skipExistingSeed === true ||
          (body.skipExistingSeed !== false && deployMode === 'update'));
      // 更新：策略/种子跳过已有；新建覆盖或清空后：允许写入
      const bootstrapSkipExisting = publishMode === 'cms' && deployMode === 'update';

      let cmsBootstrap = null;
      let cmsSeedInject = null;
      if (publishMode === 'cms') {
        if (!cmsOrigin) {
          sendJson(res, 400, {
            ok: false,
            error: 'CMS 部署需要已登录的 CMS 地址，请先在顶栏完成 CMS 登录后再上线',
          });
          return;
        }
        const baseCollections = extractCollectionsFromContractTs(detail.path);
        const reconciled = reconcileCollectionsWithSeed(detail.path, baseCollections);
        const collections = reconciled.collections;
        if (!collections.length) {
          sendJson(res, 400, {
            ok: false,
            error: '未找到 collections.contract.ts 或契约为空，请先完成蓝图生成后再 CMS 上线',
          });
          return;
        }
        if (reconciled.added.length) {
          persistCollectionsContract(detail.path, collections);
        }
        cmsBootstrap = await bootstrapSiteViaBridge({
          siteKey: detail.namespace,
          displayName: detail.displayName,
          cmsOrigin,
          siteOrigin: domain ? `https://${domain}` : '',
          skipExisting: bootstrapSkipExisting,
          clearRebuild,
          locales: detail.locales || [],
          defaultLocale: detail.defaultLocale || '',
          collections,
        });
        cmsSeedInject = await injectSeedViaBridge({
          siteKey: detail.namespace,
          seedDir: join(detail.path, 'seed'),
          cmsOrigin,
          skipExisting: skipExistingSeed || deployMode === 'update',
        });
        detail = setSiteDataSource(siteKey, 'cms', sitesDir);
      }

      // cms → workers；static → 展示 pages / 论坛问答 workers
      const { resolveDefaultDeployTarget } = await import('./server/site-types.mjs');
      const deployTarget = resolveDefaultDeployTarget(
        detail.siteType || '',
        body.deployTarget ||
          handoff?.deployTarget ||
          detail.deployTarget ||
          '',
        publishMode,
      );
      const built = await buildSiteForProduction(siteKey, sitesDir, {
        publishMode,
        cmsOrigin: publishMode === 'cms' ? cmsOrigin : '',
        deployTarget,
      });
      const deployTargetFinal = built.deployTarget || deployTarget || undefined;
      const cachePayload = attachDeployCacheFields(
        {
          siteKey: detail.namespace,
          displayName: detail.displayName || handoff?.displayName || detail.siteKey,
          distDir: built.distDir,
          domain,
          hostnames,
          projectName,
          deployTarget: deployTargetFinal,
          // Deploy 登记 FrontendSite 需要可调 CMS API 的 origin（static 也传）
          cmsOrigin: cmsOriginLoggedIn,
          cmsWorkerName:
            publishMode === 'static'
              ? undefined
              : String(body.cmsWorkerName || handoff?.cmsWorkerName || '').trim() || undefined,
          overwriteDomainBindings:
            body.overwriteDomainBindings != null
              ? Boolean(body.overwriteDomainBindings)
              : deployMode !== 'update',
          // workers 默认登记；会员挂件 / cms 发布时 static 也登记 Origin（白名单）
          syncCmsFrontendSite:
            publishMode === 'cms' &&
            Boolean(cmsOriginLoggedIn) &&
            deployTargetFinal === 'workers_static_assets',
          ensureFrontendSiteOrigin:
            Boolean(cmsOriginLoggedIn) &&
            (Boolean(detail.enableMemberAuthWidget) ||
              Boolean(body.enableMemberAuthWidget) ||
              publishMode === 'cms'),
        },
        {
          siteDir: detail.path,
          siteKey: detail.namespace || detail.siteKey,
          ttlSeconds: (() => {
            try {
              const cfg = JSON.parse(
                readFileSync(join(detail.path, 'src', 'data', 'site.config.json'), 'utf8'),
              );
              return Number(cfg?.cache?.revalidateSeconds) || undefined;
            } catch {
              return undefined;
            }
          })(),
        },
      );
      const deployed = await deployStandaloneSiteViaBridge(cachePayload);
      let cacheRules = null;
      try {
        cacheRules = await ensureCacheRulesAfterDeploy({
          domain,
          hostnames,
          ttlSeconds: cachePayload.htmlCacheTtlSeconds,
        });
      } catch (err) {
        cacheRules = {
          ok: false,
          detail: err instanceof Error ? err.message : String(err),
        };
      }
      let objectSync = null;
      if (body.syncObject !== false) {
        try {
          objectSync = syncSiteToObjectProject(
            {
              siteKey: detail.siteKey,
              displayName: detail.displayName,
              siteOrigin:
                deployed?.siteUrl || deployed?.url || (domain ? `https://${domain}` : ''),
              cmsLinked: publishMode === 'cms',
            },
            objectDir,
            sitesDir,
          );
        } catch {
          // 运营项目孵化失败不影响已成功的部署结果
        }
      }
      if (handoff && existsSync(handoffPath)) {
        try {
          writeFileSync(
            handoffPath,
            `${JSON.stringify({ ...handoff, consumedAt: new Date().toISOString() }, null, 2)}\n`,
            'utf8',
          );
        } catch {
          // ignore
        }
      }

      // 与蓝图 / 预览部件开关同源：发布体可覆写挂件开关并 rematerialize
      const widgetPatch = {};
      if (Object.prototype.hasOwnProperty.call(body, 'enableCrmWidget')) {
        widgetPatch.enableCrmWidget = Boolean(body.enableCrmWidget);
      }
      if (Object.prototype.hasOwnProperty.call(body, 'enableMemberAuthWidget')) {
        widgetPatch.enableMemberAuthWidget = Boolean(body.enableMemberAuthWidget);
      }
      if (Object.keys(widgetPatch).length) {
        const needRematerialize =
          (Object.prototype.hasOwnProperty.call(widgetPatch, 'enableCrmWidget') &&
            widgetPatch.enableCrmWidget !== Boolean(detail.enableCrmWidget)) ||
          (Object.prototype.hasOwnProperty.call(widgetPatch, 'enableMemberAuthWidget') &&
            widgetPatch.enableMemberAuthWidget !== Boolean(detail.enableMemberAuthWidget));
        if (needRematerialize) {
          const crmCtx = await buildCrmMaterializeContext(detail, widgetPatch, ctx);
          materializeBlueprintIntoSite(detail.path, detail.siteKey, widgetPatch, {
            crmOrigin: crmCtx.crmOrigin,
            crmSiteId: crmCtx.crmSiteId,
            memberOrigin: resolveMemberAuthOrigin(
              String(ctx?.cms?.origin || '').trim(),
              String(detail.memberAuthWidget?.origin || '').trim(),
            ),
          });
          detail = getSiteDetail(siteKey, sitesDir);
        }
      }

      // 阶段 B：仅当挂件启用时按最终 hostname 登记 CRM（失败不回滚 CF，返回可重试结果）
      let crmRegistration = null;
      const crmRegBody =
        body.crmRegistration && typeof body.crmRegistration === 'object'
          ? body.crmRegistration
          : null;
      const crmMode = String(crmRegBody?.mode || body.crmMode || 'skip').trim();
      const siteWantsCrm = Boolean(detail.enableCrmWidget);
      const publishCrmSiteId = String(
        crmRegBody?.siteId || crmRegBody?.crmSiteId || detail.crmWidget?.siteId || '',
      ).trim();
      if (crmMode && crmMode !== 'skip' && siteWantsCrm) {
        const hostname = resolvePublishHostname(domain, deployed);
        crmRegistration = await registerCrmHostnameAfterDeploy({
          mode: crmMode,
          hostname,
          siteName: String(
            crmRegBody?.siteName || detail.displayName || detail.siteKey,
          ).trim(),
          crmSiteId: publishCrmSiteId,
          fallbackOrigin: String(ctx?.crm?.origin || '').trim(),
        });
        // 发布建站成功时回写 siteId，便于后续预览/追加域名
        if (crmRegistration?.ok && crmRegistration.site_id) {
          materializeBlueprintIntoSite(
            detail.path,
            detail.siteKey,
            { enableCrmWidget: true },
            {
              crmOrigin: String(ctx?.crm?.origin || detail.crmWidget?.origin || '').trim(),
              crmSiteId: String(crmRegistration.site_id),
            },
          );
          detail = getSiteDetail(siteKey, sitesDir);
        }
      } else if (siteWantsCrm && crmMode === 'skip') {
        crmRegistration = { ok: true, skipped: true, mode: 'skip' };
      }

      sendJson(res, 200, {
        ok: true,
        build: built,
        deploy: deployed,
        cache: {
          htmlCacheEpoch: cachePayload.htmlCacheEpoch,
          ensureHtmlCacheRules: true,
          cacheRules,
        },
        objectSync,
        handoff,
        cmsBootstrap,
        cmsSeedInject,
        crmRegistration,
        site: detail,
      });
      return;
    }

    if (subAction === 'crm-register' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = getSiteDetail(siteKey, sitesDir);
      const hostname = resolvePublishHostname(
        body.domain || body.hostname || '',
        body.deploy || null,
      );
      const crmRegistration = await registerCrmHostnameAfterDeploy({
        mode: String(body.mode || 'attach').trim(),
        hostname,
        siteName: String(body.siteName || detail.displayName || detail.siteKey).trim(),
        crmSiteId: String(body.siteId || body.crmSiteId || '').trim(),
        fallbackOrigin: String(ctx?.crm?.origin || body.crmOrigin || '').trim(),
      });
      sendJson(res, crmRegistration.ok ? 200 : 400, {
        ok: Boolean(crmRegistration.ok),
        crmRegistration,
        hostname,
        site: detail,
        ...(crmRegistration.ok ? {} : { error: crmRegistration.error }),
      });
      return;
    }

    if (subAction === 'open-agent' && method === 'POST') {
      const body = await readJsonBody(req);
      const detail = refreshSiteInjectedAssets(siteKey, sitesDir);
      // 开原生 UI 不阻塞等 listDeployTools：Deploy 注入会自行合并已启用工具；核心三件套够用
      const toolIds = ['webdesign', 'cmsmcp', 'crmmcp'];
      const agentId = body.agentId || 'dsh_agent';
      // 优先续开当前 Studio 对话绑定的引擎会话，使原生 UI 与 WebDesign 项目对话相通
      let engineSessionId = String(body.engineSessionId || '').trim();
      if (!engineSessionId && body.sessionId) {
        const sess = getSiteSessionDetail(detail.path, String(body.sessionId));
        engineSessionId = sess?.agentSessionByEngine?.[agentId] || '';
      }
      if (!engineSessionId) {
        engineSessionId = resolveLatestEngineSessionId(detail.path, agentId);
      }
      const dispatch = await dispatchToDeployAgent({
        agentId,
        workspacePath: detail.path,
        toolIds,
        skillDirs: [join(ROOT, 'skills')],
        ...(engineSessionId ? { sessionId: engineSessionId } : {}),
      });
      sendJson(res, 200, { ok: true, dispatch, sessionId: engineSessionId || null });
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
