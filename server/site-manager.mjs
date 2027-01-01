/**
 * 站点工程管理：创建 `{workRoot}/sites/<siteKey>`、注入 Skills、异步安装依赖、SEO/GEO 体检、集合契约校验与生产构建。
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { generateSiteAgentsMd, validateCmsContract } from './platform-spec.mjs';
import {
  defaultBlueprintForSite,
  materializeBlueprintIntoSite,
  readSiteBlueprint,
  saveSiteBlueprint,
} from './blueprint-compiler.mjs';
import { ensureSiteGitRepo } from './checkpoint-manager.mjs';
import { ROOT, resolveSitesRoot, sanitizeSiteKey } from './paths.mjs';
import {
  contentModeFromDataSource,
  dataSourceFromContentMode,
  normalizeContentMode,
  resolvePreviewDataEnv,
} from './content-mode.mjs';
import { getBridgeContextSafe } from './bridge-client.mjs';
import {
  ensurePersistStateDisabled,
  getPreviewStatus,
  killOrphanProcessesForSite,
  normalizeSiteFilesystemAccess,
  startPreviewForSite,
  stopAllPreviews,
  stopSitePreview,
} from './preview-manager.mjs';
import {
  DEFAULT_FALLBACK_TEMPLATE,
  readTemplateManifest,
  resolveTemplateForSiteType,
} from './template-registry.mjs';
import {
  isAllowedMaterialExt,
  MATERIAL_MAX_BYTES,
  MATERIAL_MAX_COUNT,
  parseDocumentToMarkdown,
  rebuildContentBrief,
} from './doc-parse.mjs';

export { getPreviewStatus, stopAllPreviews, stopSitePreview };

const SKILLS_SRC_DIR = join(ROOT, 'skills');

/** Sole skill sync target — no multi-engine copies/pointers. */
const AGENT_SKILLS_REL = join('.agents', 'skills');

/**
 * @typedef {{
 *   state: 'installing' | 'error' | 'cancelled',
 *   startedAt: string,
 *   error?: string,
 *   child?: import('node:child_process').ChildProcess,
 *   log?: string,
 *   exitCode?: number | null,
 * }} InstallJob
 */
/** @type {Map<string, InstallJob>} */
const installJobs = new Map();
const INSTALL_LOG_MAX = 120_000;

function appendInstallLog(siteKey, chunk) {
  const job = installJobs.get(siteKey);
  if (!job) return;
  const next = `${job.log || ''}${chunk}`;
  job.log = next.length > INSTALL_LOG_MAX ? next.slice(-INSTALL_LOG_MAX) : next;
}

/** Astro CLI 真正可用（避免仅有 node_modules/astro 目录但 .bin 尚未链完的假 ready） */
function isAstroCliReady(siteDir) {
  const astroPkg = join(siteDir, 'node_modules', 'astro', 'package.json');
  if (!existsSync(astroPkg)) return false;
  const binName = process.platform === 'win32' ? 'astro.cmd' : 'astro';
  return existsSync(join(siteDir, 'node_modules', '.bin', binName));
}

function readJsonSafe(file, fallback = null) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonPretty(file, value) {
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function syncAgentCanonIntoSite(siteDir) {
  const destDir = join(siteDir, 'docs');
  mkdirSync(destDir, { recursive: true });
  for (const name of ['AGENT_CANON.md', 'CACHE_STRATEGY.md']) {
    const src = join(ROOT, 'docs', name);
    if (existsSync(src)) cpSync(src, join(destDir, name));
  }
}

function syncSkillsIntoSite(siteDir) {
  if (!existsSync(SKILLS_SRC_DIR)) return;
  const skillEntries = readdirSync(SKILLS_SRC_DIR, { withFileTypes: true }).filter((e) =>
    e.isDirectory()
  );
  const primaryBase = join(siteDir, AGENT_SKILLS_REL);
  mkdirSync(primaryBase, { recursive: true });
  for (const sk of skillEntries) {
    cpSync(join(SKILLS_SRC_DIR, sk.name), join(primaryBase, sk.name), { recursive: true });
  }
  syncAgentCanonIntoSite(siteDir);
}

function runProcessCommand(cwd, command, args, timeoutMs = 900000, onSpawnOrEnv = undefined, onLog = undefined, label = '') {
  return new Promise((resolveCmd, reject) => {
    const isWin = process.platform === 'win32';
    const onSpawn = typeof onSpawnOrEnv === 'function' ? onSpawnOrEnv : undefined;
    const extraEnv =
      onSpawnOrEnv && typeof onSpawnOrEnv === 'object' && !Array.isArray(onSpawnOrEnv)
        ? onSpawnOrEnv
        : undefined;
    const pretty = label || `${command} ${args.join(' ')}`.trim();
    let cmd = command;
    let fullArgs = args;
    if (isWin && command === 'npm') {
      cmd = 'cmd.exe';
      fullArgs = ['/d', '/s', '/c', `npm ${args.join(' ')}`];
    }
    const child = spawn(cmd, fullArgs, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });
    if (onSpawn) onSpawn(child);
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      reject(new Error(`执行 ${pretty} 超时`));
    }, timeoutMs);

    const push = (chunk, isErr = false) => {
      const text = chunk.toString();
      if (isErr) err += text;
      else out += text;
      if (onLog) onLog(text);
    };
    child.stdout.on('data', (d) => push(d, false));
    child.stderr.on('data', (d) => push(d, true));
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolveCmd({ stdout: out, stderr: err, code });
      } else {
        const e = new Error(`${pretty} 退出码 ${code}:\n${(err || out).slice(-800)}`);
        e.exitCode = code;
        reject(e);
      }
    });
  });
}

function runNpmCommand(cwd, args, timeoutMs = 900000, onSpawnOrEnv = undefined, onLog = undefined) {
  return runProcessCommand(cwd, 'npm', args, timeoutMs, onSpawnOrEnv, onLog, `npm ${args.join(' ')}`);
}

export function triggerSiteNpmInstall(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const siteDir = join(sitesRoot, siteKey);
  if (!existsSync(join(siteDir, 'package.json'))) {
    throw new Error(`站点不存在: ${siteKey}`);
  }
  const current = installJobs.get(siteKey);
  if (current?.state === 'installing') {
    return { ok: true, alreadyRunning: true, siteKey };
  }

  const header = `$ npm install --prefer-offline --no-audit --no-fund\n# cwd: ${siteDir}\n# started: ${new Date().toISOString()}\n\n`;
  installJobs.set(siteKey, {
    state: 'installing',
    startedAt: new Date().toISOString(),
    log: header,
    exitCode: null,
  });

  runNpmCommand(
    siteDir,
    ['install', '--prefer-offline', '--no-audit', '--no-fund'],
    900000,
    (child) => {
      const job = installJobs.get(siteKey);
      if (job) job.child = child;
    },
    (chunk) => appendInstallLog(siteKey, chunk),
  )
    .then(() => {
      const job = installJobs.get(siteKey);
      if (!job) return;
      appendInstallLog(siteKey, `\n# npm install 完成 ${new Date().toISOString()}\n`);
      // 保留短暂日志供 UI 读取后清除；状态以磁盘就绪为准
      installJobs.delete(siteKey);
    })
    .catch((err) => {
      // 删除/取消时任务已被移除
      if (!installJobs.has(siteKey)) return;
      const msg = err instanceof Error ? err.message : String(err);
      appendInstallLog(siteKey, `\n# 失败: ${msg}\n`);
      installJobs.set(siteKey, {
        state: 'error',
        startedAt: installJobs.get(siteKey)?.startedAt || new Date().toISOString(),
        error: msg,
        log: installJobs.get(siteKey)?.log || msg,
        exitCode: err?.exitCode ?? 1,
      });
    });

  return { ok: true, alreadyRunning: false, siteKey };
}

/** 终止站点正在进行的依赖安装进程树（Ctrl+C 语义），保留日志便于重试前查看。 */
export function cancelSiteNpmInstall(siteKeyRaw) {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const job = installJobs.get(siteKey);
  if (!job || job.state !== 'installing') {
    return { ok: true, cancelled: false, siteKey };
  }
  const log = `${job.log || ''}\n# 用户取消安装 (Ctrl+C) ${new Date().toISOString()}\n`;
  const pid = job.child?.pid;
  installJobs.set(siteKey, {
    state: 'cancelled',
    startedAt: job.startedAt,
    error: '安装已取消',
    log,
    exitCode: null,
  });
  if (pid) {
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
      } else {
        job.child.kill('SIGTERM');
      }
    } catch {
      // ignore
    }
  }
  return { ok: true, cancelled: true, siteKey };
}

/** 终止安装进程并清除任务（删除站点 / 换模板时用） */
function killInstallJob(siteKey) {
  const job = installJobs.get(siteKey);
  installJobs.delete(siteKey);
  const pid = job?.child?.pid;
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
    } else {
      job.child.kill('SIGTERM');
    }
  } catch {
    // ignore
  }
}

export function getSiteInstallLog(siteKeyRaw) {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const job = installJobs.get(siteKey);
  return {
    ok: true,
    siteKey,
    state: job?.state || null,
    log: job?.log || '',
    error: job?.error || null,
    startedAt: job?.startedAt || null,
  };
}

function getInstallStatus(siteKey, siteDir) {
  const job = installJobs.get(siteKey);
  if (job?.state === 'installing') {
    return { status: 'installing', error: null };
  }
  if (isAstroCliReady(siteDir)) {
    return { status: 'ready', error: null };
  }
  if (job?.state === 'error' || job?.state === 'cancelled') {
    return {
      status: 'error',
      error: job.error || (job.state === 'cancelled' ? '安装已取消' : '依赖安装失败'),
    };
  }
  // 有不完整 node_modules 时视为 pending，避免假 ready
  if (existsSync(join(siteDir, 'node_modules', 'astro'))) {
    return { status: 'pending', error: null };
  }
  return { status: 'pending', error: null };
}

export function getSiteDetail(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const siteDir = join(sitesRoot, siteKey);
  if (!existsSync(siteDir)) {
    throw new Error(`站点不存在: ${siteKey}`);
  }

  const siteCfg = readJsonSafe(join(siteDir, 'src', 'data', 'site.config.json'), {});
  const bpFile = join(siteDir, 'src', 'data', 'site.blueprint.json');
  const hasBlueprintFile = existsSync(bpFile);
  const blueprint = readSiteBlueprint(siteDir, siteKey);
  const chatHistoryExists =
    existsSync(join(siteDir, '.webdesign', 'sessions.json')) ||
    existsSync(join(siteDir, '.webdesign', 'chat-history.json'));
  const install = getInstallStatus(siteKey, siteDir);
  const preview = getPreviewStatus(siteKey);
  const hasDist =
    existsSync(join(siteDir, 'dist', 'server', 'entry.mjs')) ||
    existsSync(join(siteDir, 'dist', '_worker.js')) ||
    existsSync(join(siteDir, 'dist', 'index.html'));
  const stat = statSync(siteDir);

  const resolvedTpl = resolveTemplateForSiteType(blueprint.siteType || 'b2b');
  const crmWidgetCfg =
    siteCfg.crmWidget && typeof siteCfg.crmWidget === 'object' ? siteCfg.crmWidget : {};
  const enableCrmWidget = Boolean(
    blueprint.enableCrmWidget ?? crmWidgetCfg.enabled,
  );
  const memberAuthCfg =
    siteCfg.memberAuthWidget && typeof siteCfg.memberAuthWidget === 'object'
      ? siteCfg.memberAuthWidget
      : {};
  const enableMemberAuthWidget = Boolean(
    blueprint.enableMemberAuthWidget ?? memberAuthCfg.enabled,
  );
  return {
    siteKey,
    namespace: siteKey.replace(/-/g, '_'),
    path: siteDir.replace(/\\/g, '/'),
    displayName: siteCfg.displayName || siteKey,
    dataSource: siteCfg.dataSource || 'mock',
    locales: siteCfg.locales || ['en-US', 'zh-CN'],
    defaultLocale: siteCfg.defaultLocale || 'en-US',
    installStatus: install.status,
    installError: install.error,
    preview,
    hasDist,
    hasBlueprint: hasBlueprintFile,
    hasBuiltOnce: Boolean(blueprint.hasBuiltOnce || chatHistoryExists || hasDist),
    siteType: blueprint.siteType || 'b2b',
    deployTarget:
      blueprint.deployTarget ||
      siteCfg.deployTarget ||
      (['forum', 'qa'].includes(blueprint.siteType || siteCfg.siteType || '')
        ? 'workers_static_assets'
        : 'pages'),
    selectedModules: Array.isArray(blueprint.selectedModules) ? blueprint.selectedModules : [],
    installedTemplateDir:
      siteCfg.installedTemplateDir || blueprint.installedTemplateDir || DEFAULT_FALLBACK_TEMPLATE,
    hasDedicatedTemplate: resolvedTpl.hasDedicatedTemplate,
    topic: blueprint.topic || '',
    enableCrmWidget,
    crmWidget: {
      enabled: enableCrmWidget,
      origin: String(crmWidgetCfg.origin || '').trim(),
      siteId: String(crmWidgetCfg.siteId || crmWidgetCfg.site_id || '').trim(),
    },
    enableMemberAuthWidget,
    memberAuthWidget: {
      enabled: enableMemberAuthWidget,
      origin: String(memberAuthCfg.origin || '').trim(),
      siteKey: String(memberAuthCfg.siteKey || siteKey || '').trim(),
      theme: String(memberAuthCfg.theme || 'official').trim() || 'official',
      mount: String(memberAuthCfg.mount || 'header-left').trim() || 'header-left',
    },
    updatedAt: stat.mtime.toISOString(),
  };
}

export function listSites(sitesDirOverride = '') {
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const entries = readdirSync(sitesRoot, { withFileTypes: true });
  const list = [];

  for (const ent of entries) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
    const siteDir = join(sitesRoot, ent.name);
    if (!existsSync(join(siteDir, 'package.json'))) continue;
    list.push(getSiteDetail(ent.name, sitesRoot));
  }

  list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return { sitesRoot, sites: list };
}

/**
 * 在 `{workRoot}/sites/<siteKey>` 创建新站点：移入 Astro v7 基础代码、注入 Skills/AGENTS.md，并启动后台依赖安装。
 */
/**
 * 将站点 seed/*.json 中的 collectionSlug 规范重写为 `${ns}_${logical}`，
 * 确保任意站点类型调用 Deploy `deploy_inject_seed` 时都能精准命中该站点独立集合。
 */
function normalizeSeedCollectionSlugs(siteDir, ns) {
  const seedDir = join(siteDir, 'seed');
  if (!existsSync(seedDir)) return;
  for (const ent of readdirSync(seedDir, { withFileTypes: true })) {
    if (!ent.isFile() || !ent.name.endsWith('.json') || ent.name === 'seed.manifest.json') continue;
    const filePath = join(seedDir, ent.name);
    const parsed = readJsonSafe(filePath, null);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) continue;
    const logical = ent.name.replace(/\.json$/i, '').replace(/-/g, '_');
    const curSlug = String(parsed.collectionSlug || '').trim();
    if (!curSlug || (!curSlug.startsWith(`${ns}_`) && !curSlug.startsWith('b2b_'))) {
      parsed.collectionSlug = `${ns}_${logical}`;
      writeJsonPretty(filePath, parsed);
    }
  }
}

export function createSiteProject(input, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(input.siteKey);
  const topic = String(input.topic || '').trim();
  if (!topic) {
    throw new Error('请填写一句话描述你要建什么网站');
  }
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const siteDir = join(sitesRoot, siteKey);

  if (existsSync(join(siteDir, 'package.json'))) {
    throw new Error(`站点 "${siteKey}" 已存在，请直接点击「用 Agent 打开」`);
  }

  const requestedSiteType = String(input.siteType || 'b2b').trim() || 'b2b';
  const resolvedTpl = resolveTemplateForSiteType(requestedSiteType);
  if (!existsSync(resolvedTpl.templatePath)) {
    throw new Error(`缺少 Astro 基础工程模板: ${resolvedTpl.templatePath}`);
  }

  mkdirSync(siteDir, { recursive: true });
  cpSync(resolvedTpl.templatePath, siteDir, {
    recursive: true,
    filter: (src) => !/[\\/](?:node_modules|\.astro|dist|\.git)(?:[\\/]|$)/.test(src),
  });

  const displayName = String(input.displayName || '').trim() || siteKey;
  const ns = siteKey.replace(/-/g, '_');

  const siteCfgFile = join(siteDir, 'src', 'data', 'site.config.json');
  const existingCfg = readJsonSafe(siteCfgFile, {});
  writeJsonPretty(siteCfgFile, {
    ...existingCfg,
    siteKey: ns,
    siteType: requestedSiteType,
    installedTemplateDir: resolvedTpl.templateDirName,
    displayName,
    dataSource: 'mock',
  });

  // 向导建站前暂存：先迁入业务资料，再迁入 Logo（Logo 迁入不再清空 materials）
  const promotedMaterials = promoteStagedMaterialsToSite(siteKey, sitesRoot);
  const promotedLogo = promoteStagedLogoToSite(siteKey, sitesRoot);

  // 将「定位与主题」写入初始蓝图，并立即物化合规的 collections.contract.ts 与 seed collectionSlug
  const initialBlueprint = defaultBlueprintForSite(
    siteKey,
    { ...existingCfg, displayName },
    {
      topic,
      siteType: requestedSiteType,
      installedTemplateDir: resolvedTpl.templateDirName,
      industryId: String(input.industryId || '').trim(),
      customIndustryName: String(input.customIndustryName || '').trim(),
      deployTarget: input.deployTarget || '',
    },
  );
  if (promotedLogo) {
    initialBlueprint.logoPath = promotedLogo;
  }
  if (promotedMaterials.materialDocs?.length) {
    initialBlueprint.materialDocs = promotedMaterials.materialDocs;
    initialBlueprint.contentSourceMode = 'materials';
  }
  if (input.contentSourceMode === 'materials' || input.contentSourceMode === 'agent') {
    initialBlueprint.contentSourceMode = input.contentSourceMode;
  }
  if (Array.isArray(input.materialDocs) && input.materialDocs.length && !initialBlueprint.materialDocs?.length) {
    initialBlueprint.materialDocs = input.materialDocs;
  }
  if (String(input.realBusinessMaterials || '').trim()) {
    initialBlueprint.realBusinessMaterials = String(input.realBusinessMaterials).trim();
  }
  if (Array.isArray(input.referenceSites) && input.referenceSites.length) {
    initialBlueprint.referenceSites = input.referenceSites
      .filter((r) => r && String(r.url || '').trim())
      .map((r) => ({
        url: String(r.url).trim(),
        aspects: Array.isArray(r.aspects) ? r.aspects.map(String).filter(Boolean) : [],
      }));
  }
  writeJsonPretty(join(siteDir, 'src', 'data', 'site.blueprint.json'), initialBlueprint);
  normalizeSeedCollectionSlugs(siteDir, ns);
  materializeBlueprintIntoSite(siteDir, siteKey, initialBlueprint);

  const wranglerPath = join(siteDir, 'wrangler.jsonc');
  const existingWrangler = readJsonSafe(wranglerPath, null);
  if (existingWrangler) {
    existingWrangler.name = `site-${siteKey}`;
    writeJsonPretty(wranglerPath, existingWrangler);
  }

  writeFileSync(join(siteDir, 'AGENTS.md'), generateSiteAgentsMd(siteKey, displayName), 'utf8');
  syncSkillsIntoSite(siteDir);
  ensurePersistStateDisabled(siteDir);
  normalizeSiteFilesystemAccess(siteDir, { deep: false });
  ensureSiteGitRepo(siteDir);
  triggerSiteNpmInstall(siteKey, sitesRoot);

  return getSiteDetail(siteKey, sitesRoot);
}

/**
 * 首次构建前无损切换站点类型并重装对应独立模板：
 * - 保留 .webdesign/、.git/、node_modules/ 与已上传 Logo；
 * - 仅当 package.json 依赖清单发生变化时才重新触发 npm install；
 * - 若站点已完成过构建 (hasBuiltOnce=true)，拒绝覆盖以保护用户独立修改后的源码。
 */
export function reinstallSiteTemplate(siteKeyRaw, nextSiteTypeRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const siteDir = join(sitesRoot, siteKey);
  if (!existsSync(join(siteDir, 'package.json'))) {
    throw new Error(`站点不存在: ${siteKey}`);
  }

  const detail = getSiteDetail(siteKey, sitesRoot);
  const nextSiteType = String(nextSiteTypeRaw || 'b2b').trim() || 'b2b';
  const targetTpl = resolveTemplateForSiteType(nextSiteType);

  if (detail.installedTemplateDir === targetTpl.templateDirName) {
    return { switched: false, site: detail };
  }
  if (detail.hasBuiltOnce) {
    throw new Error('该站点已完成构建并独立演进，为保护你的源码修改，不支持直接覆盖更换站点类型模板；请新建站点。');
  }
  if (!existsSync(targetTpl.templatePath)) {
    throw new Error(`缺少目标站点模板: ${targetTpl.templatePath}`);
  }

  killInstallJob(siteKey);
  stopSitePreview(siteKey);

  // 备份已上传的 Logo 文件与旧 package.json 依赖摘要
  const oldPkg = readJsonSafe(join(siteDir, 'package.json'), {});
  const oldDepsSig = JSON.stringify({
    dependencies: oldPkg?.dependencies || {},
    devDependencies: oldPkg?.devDependencies || {},
  });
  const savedLogos = [];
  for (const relDir of ['public', join('seed', 'media')]) {
    const dir = join(siteDir, relDir);
    if (!existsSync(dir)) continue;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.isFile() && /^logo\.[a-z0-9]+$/i.test(ent.name)) {
        savedLogos.push({
          relPath: join(relDir, ent.name),
          buf: readFileSync(join(dir, ent.name)),
        });
      }
    }
  }

  const oldBlueprint = readSiteBlueprint(siteDir, siteKey);
  const keepTopEntries = new Set(['.git', '.webdesign', 'node_modules']);
  for (const ent of readdirSync(siteDir, { withFileTypes: true })) {
    if (keepTopEntries.has(ent.name)) continue;
    rmSync(join(siteDir, ent.name), { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
  }

  cpSync(targetTpl.templatePath, siteDir, {
    recursive: true,
    filter: (src) => !/[\\/](?:node_modules|\.astro|dist|\.git)(?:[\\/]|$)/.test(src),
  });

  // 恢复用户已上传的 Logo
  for (const item of savedLogos) {
    const targetFile = join(siteDir, item.relPath);
    mkdirSync(resolve(targetFile, '..'), { recursive: true });
    writeFileSync(targetFile, item.buf);
  }

  const ns = siteKey.replace(/-/g, '_');
  const displayName = oldBlueprint.displayName || detail.displayName || siteKey;
  const siteCfgFile = join(siteDir, 'src', 'data', 'site.config.json');
  const newTplCfg = readJsonSafe(siteCfgFile, {});
  writeJsonPretty(siteCfgFile, {
    ...newTplCfg,
    siteKey: ns,
    siteType: nextSiteType,
    installedTemplateDir: targetTpl.templateDirName,
    displayName,
    dataSource: 'mock',
  });

  const nextBlueprint = defaultBlueprintForSite(
    siteKey,
    { ...newTplCfg, displayName },
    {
      topic: oldBlueprint.topic,
      siteType: nextSiteType,
      installedTemplateDir: targetTpl.templateDirName,
      industryId: nextSiteType === 'b2b' ? oldBlueprint.industryId : '',
      customIndustryName: nextSiteType === 'b2b' ? oldBlueprint.customIndustryName : '',
    },
  );
  nextBlueprint.logoPath = oldBlueprint.logoPath || '';
  nextBlueprint.referenceSites = oldBlueprint.referenceSites || [];
  nextBlueprint.realBusinessMaterials = oldBlueprint.realBusinessMaterials || '';
  nextBlueprint.linkedObjectProjectId = oldBlueprint.linkedObjectProjectId || '';
  nextBlueprint.contentSourceMode = oldBlueprint.contentSourceMode || 'agent';
  nextBlueprint.materialDocs = Array.isArray(oldBlueprint.materialDocs) ? oldBlueprint.materialDocs : [];
  writeJsonPretty(join(siteDir, 'src', 'data', 'site.blueprint.json'), nextBlueprint);

  const wranglerPath = join(siteDir, 'wrangler.jsonc');
  const existingWrangler = readJsonSafe(wranglerPath, null);
  if (existingWrangler) {
    existingWrangler.name = `site-${siteKey}`;
    writeJsonPretty(wranglerPath, existingWrangler);
  }

  writeFileSync(join(siteDir, 'AGENTS.md'), generateSiteAgentsMd(siteKey, displayName), 'utf8');
  syncSkillsIntoSite(siteDir);
  ensurePersistStateDisabled(siteDir);

  const newPkg = readJsonSafe(join(siteDir, 'package.json'), {});
  const newDepsSig = JSON.stringify({
    dependencies: newPkg?.dependencies || {},
    devDependencies: newPkg?.devDependencies || {},
  });
  const hasAstroModules = existsSync(join(siteDir, 'node_modules', 'astro'));
  if (!hasAstroModules || oldDepsSig !== newDepsSig) {
    triggerSiteNpmInstall(siteKey, sitesRoot);
  }

  return {
    switched: true,
    templateDirName: targetTpl.templateDirName,
    blueprint: nextBlueprint,
    site: getSiteDetail(siteKey, sitesRoot),
  };
}

/**
 * 刷新已有站点的 Skills / AGENTS.md / 关键预览基建（打开 Agent 或预览前调用）。
 * 同步 astro.config 与 static-paths，修复 Pages 静态化后本地预览 GetStaticPathsRequired。
 */
export function refreshSiteInjectedAssets(siteKeyRaw, sitesDirOverride = '') {
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  syncSkillsIntoSite(detail.path);
  const agentsMdPath = join(detail.path, 'AGENTS.md');
  if (!existsSync(agentsMdPath)) {
    writeFileSync(agentsMdPath, generateSiteAgentsMd(detail.siteKey, detail.displayName), 'utf8');
  }
  const tplDir = detail.installedTemplateDir || DEFAULT_FALLBACK_TEMPLATE;
  const tplRoot = join(ROOT, 'templates', tplDir);
  const syncPairs = [
    ['src/core/dev/InlineEditorOverlay.astro', 'src/core/dev/InlineEditorOverlay.astro'],
    ['src/core/i18n/static-paths.ts', 'src/core/i18n/static-paths.ts'],
    ['src/core/i18n/locale.ts', 'src/core/i18n/locale.ts'],
    ['src/middleware.ts', 'src/middleware.ts'],
    ['src/pages/index.astro', 'src/pages/index.astro'],
    ['src/components/CrmChatWidget.astro', 'src/components/CrmChatWidget.astro'],
    ['src/layouts/BaseLayout.astro', 'src/layouts/BaseLayout.astro'],
    ['astro.config.mjs', 'astro.config.mjs'],
  ];
  for (const [relSrc, relDest] of syncPairs) {
    const src = join(tplRoot, relSrc);
    const dest = join(detail.path, relDest);
    if (!existsSync(src)) continue;
    try {
      mkdirSync(resolve(dest, '..'), { recursive: true });
      copyFileSync(src, dest);
    } catch {
      // ignore locked / read-only site files
    }
  }
  // SEO：默认语种无前缀（与模板 routingMode 对齐）
  try {
    const siteCfgFile = join(detail.path, 'src', 'data', 'site.config.json');
    if (existsSync(siteCfgFile)) {
      const siteCfg = readJsonSafe(siteCfgFile, {});
      if (siteCfg.routingMode !== 'prefix_except_default') {
        writeJsonPretty(siteCfgFile, { ...siteCfg, routingMode: 'prefix_except_default' });
      }
    }
  } catch {
    // ignore
  }
  return getSiteDetail(siteKeyRaw, sitesDirOverride);
}

function scheduleTrashCleanup(trashDir) {
  if (!trashDir) return;
  const run = () => {
    try {
      rmSync(trashDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 });
    } catch {
      if (process.platform === 'win32') {
        spawnSync('cmd.exe', ['/d', '/s', '/c', `rd /s /q "${trashDir}"`], {
          windowsHide: true,
          timeout: 30000,
        });
      }
    }
  };
  setTimeout(run, 800);
  setTimeout(run, 4000);
}

/**
 * 删除失败时把站点根改名旁路，立刻腾出 siteKey，后台再清垃圾目录。
 * @returns {string|null} trash 路径；改名失败则 null
 */
function evacuateLockedSiteDir(siteDir, sitesRoot, siteKey) {
  const parent = dirname(siteDir);
  if (resolve(parent) !== resolve(sitesRoot)) return null;
  const trashName = `.trash-${siteKey}-${process.pid}-${Date.now()}`;
  const trashDir = join(sitesRoot, trashName);
  try {
    renameSync(siteDir, trashDir);
  } catch {
    return null;
  }
  scheduleTrashCleanup(trashDir);
  return trashDir;
}

export async function deleteSiteProject(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolve(resolveSitesRoot(sitesDirOverride));
  const siteDir = resolve(join(sitesRoot, siteKey));
  if (!siteDir.startsWith(sitesRoot) || siteDir === sitesRoot) {
    throw new Error('非法的站点目录路径');
  }
  if (!existsSync(siteDir)) {
    throw new Error(`站点不存在: ${siteKey}`);
  }
  killInstallJob(siteKey);
  stopSitePreview(siteKey);
  killOrphanProcessesForSite(siteKey, siteDir);
  // 顺带清掉同 key 的建站前暂存（若有残留）
  try {
    removeStagedSiteLogo(siteKey, sitesRoot);
  } catch {
    // ignore
  }

  // 等待 Windows 异步回收刚关闭的 fs.watch / Agent cwd 句柄
  await new Promise((r) => setTimeout(r, 500));

  // Windows 下 .git 对象与部分目录可能带只读/ACL 限制：先清只读位并复位当前用户写权限
  if (process.platform === 'win32') {
    try {
      spawnSync('attrib', ['-R', '-H', '-S', '/S', '/D', join(siteDir, '*')], {
        windowsHide: true,
        timeout: 15000,
      });
    } catch {
      // ignore
    }
  }

  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      rmSync(siteDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 350 });
      if (!existsSync(siteDir)) break;
    } catch (err) {
      lastErr = err;
      if (existsSync(siteDir)) {
        // 再解除一轮占用（Agent 可能刚被拉起 / 句柄滞后）
        killOrphanProcessesForSite(siteKey, siteDir);
        await new Promise((r) => setTimeout(r, 350 + attempt * 250));
        if (process.platform === 'win32') {
          if (attempt === 0) {
            normalizeSiteFilesystemAccess(siteDir, { deep: true });
          }
          spawnSync('cmd.exe', ['/d', '/s', '/c', `rd /s /q "${siteDir}"`], {
            windowsHide: true,
            timeout: 20000,
          });
        }
      }
    }
  }

  if (existsSync(siteDir)) {
    const trash = evacuateLockedSiteDir(siteDir, sitesRoot, siteKey);
    if (trash) {
      return {
        deleted: siteKey,
        path: siteDir.replace(/\\/g, '/'),
        deferredCleanup: trash.replace(/\\/g, '/'),
      };
    }
    const rawMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || '权限被拒绝或目录被占用');
    throw new Error(
      `物理删除目录失败（已尝试结束占用进程仍失败）：${rawMsg}`,
    );
  }
  return { deleted: siteKey, path: siteDir.replace(/\\/g, '/') };
}

export function extractCollectionsFromContractTs(siteDir) {
  const tsPath = join(siteDir, 'src', 'data', 'contracts', 'collections.contract.ts');
  if (!existsSync(tsPath)) return [];
  const raw = readFileSync(tsPath, 'utf8');
  const markerIdx = raw.indexOf('SITE_COLLECTIONS_CONTRACT');
  if (markerIdx < 0) return [];
  const eqIdx = raw.indexOf('=', markerIdx);
  const arrStart = raw.indexOf('[', eqIdx);
  const arrEnd = raw.lastIndexOf(']');
  if (arrStart < 0 || arrEnd <= arrStart) return [];

  const literal = raw.slice(arrStart, arrEnd + 1);
  try {
    const fn = new Function(`"use strict"; return (${literal});`);
    const parsed = fn();
    if (Array.isArray(parsed) && parsed.length) return parsed;
  } catch {
    // starter 模板常含 SEO_SCHEMA_GEO_FIELDS.map / 展开，无法直接 eval
  }

  // 回退：扫描 logical / 邻近 apiMode（starter 含 .map 展开时无法 eval）
  const submitOnly = new Set(['inquiry', 'online_message', 'subscriber', 'b2b_inquiry']);
  const blocks = [];
  const logicalRe = /logical:\s*['"]([\w-]+)['"]/g;
  let m;
  while ((m = logicalRe.exec(literal)) !== null) {
    const logical = m[1];
    const window = literal.slice(m.index, m.index + 400);
    const apiModeMatch = window.match(/apiMode:\s*['"]([\w-]+)['"]/);
    const modelMatch = window.match(/modelSlug:\s*['"]([\w-]+)['"]/);
    const nameMatch = window.match(/name:\s*['"]([^'"]+)['"]/);
    const apiMode = apiModeMatch
      ? apiModeMatch[1]
      : submitOnly.has(logical)
        ? 'submit_only'
        : 'public_read';
    blocks.push({
      logical,
      name: nameMatch ? nameMatch[1] : logical,
      modelSlug: modelMatch ? modelMatch[1] : logical,
      apiMode,
      reuseGlobalModel: /reuseGlobalModel:\s*true/.test(window),
    });
  }
  return blocks;
}

export {
  inferCmsFieldsFromSeedDoc,
  listSeedCollectionDocs,
  persistCollectionsContract,
  reconcileCollectionsWithSeed,
  syncContractAndModulesFromSeed,
} from './cms-seed-reconcile.mjs';

export function inspectSiteCmsContract(siteKeyRaw, sitesDirOverride = '') {
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  const collections = extractCollectionsFromContractTs(detail.path);
  return validateCmsContract(detail.siteKey, collections);
}

/**
 * 写入 site.config.json 的 dataSource（mock | cms）。
 * 切到 cms 时同步 deployTarget=workers_static_assets。
 */
export function setSiteDataSource(siteKeyRaw, dataSourceRaw, sitesDirOverride = '') {
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  const next = String(dataSourceRaw || '').trim() === 'cms' ? 'cms' : 'mock';
  const siteCfgFile = join(detail.path, 'src', 'data', 'site.config.json');
  const siteCfg = readJsonSafe(siteCfgFile, {});
  const prev = siteCfg.dataSource || 'mock';
  const patch = { ...siteCfg, dataSource: next };
  if (next === 'cms') {
    patch.deployTarget = 'workers_static_assets';
  }
  if (prev === next && siteCfg.deployTarget === patch.deployTarget) {
    return getSiteDetail(siteKeyRaw, sitesDirOverride);
  }
  writeJsonPretty(siteCfgFile, patch);
  return getSiteDetail(siteKeyRaw, sitesDirOverride);
}

/**
 * Studio 内容模式切换：local↔live（持久化 dataSource，必要时重启预览注入 CMS env）。
 * @param {string} siteKeyRaw
 * @param {string} modeRaw local|live|mock|cms
 * @param {string} [sitesDirOverride]
 * @param {{ restartPreview?: boolean }} [opts]
 */
export async function switchSiteContentMode(
  siteKeyRaw,
  modeRaw,
  sitesDirOverride = '',
  opts = {},
) {
  const mode = normalizeContentMode(modeRaw);
  const dataSource = dataSourceFromContentMode(mode);
  const restartPreview = opts.restartPreview !== false;

  if (mode === 'live') {
    const ctx = await getBridgeContextSafe();
    if (!ctx?.cms?.loggedIn || !String(ctx?.cms?.origin || '').trim()) {
      throw new Error('切换到直连线上前，请先在 Deploy / 工作台顶栏登录 CMS');
    }
  }

  const site = setSiteDataSource(siteKeyRaw, dataSource, sitesDirOverride);
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  const { env, warnings } = await resolvePreviewDataEnv(detail);

  let preview = getPreviewStatus(detail.siteKey);
  let previewRestarted = false;
  if (restartPreview && preview?.running) {
    stopSitePreview(detail.siteKey);
    preview = await startPreviewForSite(detail.siteKey, detail.path, env);
    previewRestarted = true;
  }

  return {
    ok: true,
    mode,
    dataSource,
    contentMode: mode,
    site: getSiteDetail(siteKeyRaw, sitesDirOverride) || site,
    preview,
    previewRestarted,
    warnings,
  };
}

/**
 * 确定性 SEO & GEO 合规体检器（供 Agent 在对话开发与上线前调用）。
 */
export function auditSiteSeoGeo(siteKeyRaw, sitesDirOverride = '') {
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  const siteDir = detail.path;
  const checks = [];
  const push = (id, category, ok, title, detailMsg) => {
    checks.push({ id, category, ok: Boolean(ok), title, detail: detailMsg });
  };

  push(
    'seo-head',
    'SEO',
    existsSync(join(siteDir, 'src', 'core', 'seo', 'SeoHead.astro')),
    'SeoHead 元标签与 hreflang 组件',
    '检查 Canonical / OpenGraph / hreflang / JSON-LD 注入组件是否存在'
  );
  push(
    'robots-sitemap',
    'SEO',
    existsSync(join(siteDir, 'src', 'pages', 'robots.txt.ts')) &&
      existsSync(join(siteDir, 'src', 'pages', 'sitemap.xml.ts')),
    '动态 robots.txt 与多语种 sitemap.xml',
    '确保搜索引擎可自动发现所有语种静态与详情路由'
  );
  push(
    'llms-txt',
    'GEO',
    existsSync(join(siteDir, 'src', 'pages', 'llms.txt.ts')),
    'AI 索引入口 /llms.txt',
    '为大模型与 AI 搜索提供结构化企业与产品事实索引'
  );
  push(
    'llms-full-txt',
    'GEO',
    existsSync(join(siteDir, 'src', 'pages', 'llms-full.txt.ts')),
    'AI 全文索引入口 /llms-full.txt',
    '为 ChatGPT / Perplexity / Kimi 等提供可一次抓取的扩展事实全文'
  );
  push(
    'geo-answer-comp',
    'GEO',
    existsSync(join(siteDir, 'src', 'core', 'geo', 'GeoAnswer.astro')),
    'GeoAnswer 语义简答组件',
    '在核心页面首屏提供 AI 可直接引用的客观结论块'
  );
  push(
    'edge-cache',
    'PERF',
    existsSync(join(siteDir, 'src', 'middleware.ts')) &&
      existsSync(join(siteDir, 'src', 'pages', 'api', 'revalidate.ts')),
    '48h 边缘 HTML 缓存与 /api/revalidate',
    '保障 Cloudflare 高并发命中率与后台更新精准清缓存'
  );

  const tplManifest = readTemplateManifest(siteDir);
  const auditRules = tplManifest?.auditRules || {};
  const minGeoPages = typeof auditRules.minGeoAnswerPages === 'number' ? auditRules.minGeoAnswerPages : 2;

  const pageFiles = [];
  const walkAstro = (dir) => {
    if (!existsSync(dir)) return;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'api' || ent.name === '__webdesign' || ent.name === '.well-known') continue;
        walkAstro(full);
      } else if (ent.name.endsWith('.astro') && ent.name !== '404.astro') {
        pageFiles.push(full);
      }
    }
  };
  const localePagesDir = join(siteDir, 'src', 'pages', '[locale]');
  if (existsSync(localePagesDir)) {
    walkAstro(localePagesDir);
  } else {
    walkAstro(join(siteDir, 'src', 'pages'));
  }

  const missingH1 = [];
  let geoAnswerUsedCount = 0;
  for (const file of pageFiles) {
    const content = readFileSync(file, 'utf8');
    if (!/<h1[\s>]/i.test(content)) {
      missingH1.push(file.slice(siteDir.length + 1).replace(/\\/g, '/'));
    }
    if (content.includes('GeoAnswer')) {
      geoAnswerUsedCount += 1;
    }
  }

  push(
    'page-h1',
    'SEO',
    pageFiles.length > 0 && missingH1.length === 0,
    `业务页面唯一 H1 标签检查（共 ${pageFiles.length} 页）`,
    missingH1.length === 0 ? '全部业务页面均包含 H1 标题' : `缺少 H1 的页面: ${missingH1.join(', ')}`
  );
  push(
    'geo-answer-usage',
    'GEO',
    geoAnswerUsedCount >= minGeoPages,
    `核心页面 GeoAnswer 覆盖率（已接入 ${geoAnswerUsedCount} 类页面）`,
    geoAnswerUsedCount >= minGeoPages
      ? '核心页面已挂载 GEO 简答摘要'
      : `建议至少在 ${minGeoPages} 个核心页面挂载 <GeoAnswer />`
  );

  if (auditRules.requireRssFeed) {
    push(
      'rss-feed',
      'SEO',
      existsSync(join(siteDir, 'src', 'pages', 'rss.xml.ts')),
      'RSS 订阅源 /rss.xml',
      '为阅读器与聚合分发渠道提供标准 RSS XML 订阅流'
    );
  }
  if (auditRules.requireAffiliateGoRoute) {
    push(
      'affiliate-go-route',
      'SEO',
      existsSync(join(siteDir, 'src', 'pages', 'go', '[slug].ts')),
      '联盟外链追踪跳板 /go/[slug]',
      '统一收口联盟外链并输出 noindex 响应头，保护站点 SEO 权重'
    );
  }

  const companySeed = readJsonSafe(join(siteDir, 'seed', 'company_info.json'), {});
  const defLoc = detail.defaultLocale || 'en-US';
  const firstLocales = companySeed?.items?.[0]?.locales || {};
  const companyRow = firstLocales[defLoc] || Object.values(firstLocales)[0] || {};
  const companyShort = companyRow?.short_answer;
  push(
    'seed-short-answer',
    'GEO',
    Boolean(companyShort && String(companyShort).trim().length >= 20),
    'seed/company_info.json 企业 GEO 简答完备度',
    companyShort ? '已提供高信息密度的企业核心摘要' : 'seed/company_info.json 缺少 short_answer'
  );

  const passed = checks.filter((c) => c.ok).length;
  return {
    siteKey: detail.siteKey,
    score: Math.round((passed / checks.length) * 100),
    passed,
    total: checks.length,
    allPassed: passed === checks.length,
    checks,
  };
}

/**
 * 启动站点本地预览服务（委托给 preview-manager，内置孤儿回收与异常自愈）。
 * 按当前 dataSource 注入 PUBLIC_DATA_SOURCE / PUBLIC_CMS_API_BASE。
 */
export async function startSitePreview(siteKeyRaw, sitesDirOverride = '') {
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  const { env, warnings } = await resolvePreviewDataEnv(detail);
  if (detail.dataSource === 'cms' && !env.PUBLIC_CMS_API_BASE) {
    const hint = warnings[0] || '直连模式缺少 CMS 地址';
    throw new Error(`${hint}；或先切换到「本地」模式再预览`);
  }
  return startPreviewForSite(detail.siteKey, detail.path, env);
}

export async function buildSiteForProduction(siteKeyRaw, sitesDirOverride = '', buildOptions = {}) {
  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  if (!existsSync(join(detail.path, 'node_modules', 'astro'))) {
    await runNpmCommand(
      detail.path,
      ['install', '--prefer-offline', '--no-audit', '--no-fund'],
      900000
    );
  }
  const siteCfg = readJsonSafe(join(detail.path, 'src', 'data', 'site.config.json'), {});
  const bp = readJsonSafe(join(detail.path, 'src', 'data', 'site.blueprint.json'), {});
  const { resolveDefaultDeployTarget, DEPLOY_TARGET_WORKERS, DEPLOY_TARGET_PAGES } =
    await import('./site-types.mjs');
  let cmsOrigin = String(buildOptions.cmsOrigin || '').trim().replace(/\/$/, '');
  const publishMode = String(buildOptions.publishMode || '').trim(); // static | cms | ''

  // cms → workers；static → 展示 pages / 论坛问答 workers
  let deployTarget = String(buildOptions.deployTarget || '').trim();
  const siteTypeId = detail.siteType || bp.siteType || siteCfg.siteType || 'b2b';
  if (publishMode === 'cms' || publishMode === 'static') {
    deployTarget = resolveDefaultDeployTarget(
      siteTypeId,
      deployTarget || bp.deployTarget || siteCfg.deployTarget || detail.deployTarget || '',
      publishMode,
    );
  } else if (deployTarget !== DEPLOY_TARGET_PAGES && deployTarget !== DEPLOY_TARGET_WORKERS) {
    deployTarget = resolveDefaultDeployTarget(
      siteTypeId,
      bp.deployTarget || siteCfg.deployTarget || detail.deployTarget || '',
    );
  }

  // publishMode 决定读数；deployTarget 决定产物（cms 展示站 = SSR + 边缘缓存，非烤 HTML）
  let useCmsData =
    publishMode === 'static'
      ? false
      : publishMode === 'cms' ||
        Boolean(cmsOrigin) ||
        siteCfg.dataSource === 'cms';

  if (useCmsData && !cmsOrigin) {
    try {
      const { getBridgeContextSafe } = await import('./bridge-client.mjs');
      const ctx = await getBridgeContextSafe();
      cmsOrigin = String(ctx?.cms?.origin || '').trim().replace(/\/$/, '');
    } catch {
      // ignore
    }
  }

  const buildEnv = {
    CIZHENYU_DEPLOY_TARGET: deployTarget,
    SITE_KEY: detail.siteKey || detail.namespace || '',
  };
  if (useCmsData) {
    if (!cmsOrigin) {
      throw new Error(
        'CMS 构建缺少 PUBLIC_CMS_API_BASE：请先在顶栏登录 CMS，或改用 publishMode=static（同一 cmsFetchData→seed transport，内容烤进产物）',
      );
    }
    buildEnv.PUBLIC_CMS_API_BASE = cmsOrigin;
    buildEnv.PUBLIC_CMS_API_PREFIX = String(buildOptions.cmsApiPrefix || '/api/p').trim() || '/api/p';
    buildEnv.PUBLIC_DATA_SOURCE = 'cms';
    buildEnv.CMS_TRANSPORT = 'http';
    if (buildOptions.mediaBase) {
      buildEnv.PUBLIC_MEDIA_BASE = String(buildOptions.mediaBase).trim().replace(/\/$/, '');
    }
  } else {
    // publishMode=static：强制 mock（seed transport），与 cms 共用 loader；避免 config 残留 cms 却无 API Base
    buildEnv.PUBLIC_DATA_SOURCE = 'mock';
  }

  // 按目标选脚本，避免 package.json 默认 "build" 写死 pages 盖掉 workers 站
  const pkg = readJsonSafe(join(detail.path, 'package.json'), {});
  const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
  const preferredScript =
    deployTarget === DEPLOY_TARGET_WORKERS ? 'build:workers' : 'build:pages';
  const targetRunner = join(detail.path, 'scripts', 'build-with-target.mjs');
  let res;
  if (scripts[preferredScript]) {
    res = await runNpmCommand(detail.path, ['run', preferredScript], 600000, buildEnv);
  } else if (existsSync(targetRunner)) {
    res = await runProcessCommand(
      detail.path,
      process.execPath,
      [targetRunner, deployTarget],
      600000,
      buildEnv,
      `node scripts/build-with-target.mjs ${deployTarget}`,
    );
  } else {
    res = await runNpmCommand(detail.path, ['run', 'build'], 600000, buildEnv);
  }
  const distDir = join(detail.path, 'dist').replace(/\\/g, '/');
  const hasEntry = existsSync(join(detail.path, 'dist', 'server', 'entry.mjs'));
  if (deployTarget === 'pages' && hasEntry) {
    throw new Error(
      `deployTarget=pages 但产物含 dist/server/entry.mjs；请用 Pages 静态构建（CIZHENYU_DEPLOY_TARGET=pages）后重试`,
    );
  }
  if (deployTarget === 'workers_static_assets' && !hasEntry) {
    throw new Error(
      `deployTarget=workers_static_assets 但缺少 dist/server/entry.mjs；请用 Workers 构建后重试`,
    );
  }

  // 回写 site.config，避免残留 pages 误导下次发布 / Studio
  if (siteCfg.deployTarget !== deployTarget) {
    try {
      writeJsonPretty(join(detail.path, 'src', 'data', 'site.config.json'), {
        ...siteCfg,
        deployTarget,
      });
    } catch {
      // 非致命
    }
  }

  return {
    ok: true,
    siteKey: detail.siteKey,
    distDir,
    deployTarget,
    logs: (res.stdout + '\n' + res.stderr).trim().slice(-2000),
  };
}

/** 建站前 Logo 暂存根：`{sitesRoot}/.webdesign-staging/<siteKey>/`（点开头，不进入站点列表） */
function resolveStagingRoot(sitesDirOverride = '') {
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  return join(sitesRoot, '.webdesign-staging');
}

function resolveStagingSiteDir(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  return { siteKey, dir: join(resolveStagingRoot(sitesDirOverride), siteKey) };
}

function siteProjectExists(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  return existsSync(join(sitesRoot, siteKey, 'package.json'));
}

/** 清空暂存目录内 logo.*，返回绝对路径列表 */
function clearStagedLogoFiles(stagingDir) {
  const removed = [];
  if (!existsSync(stagingDir)) return removed;
  for (const ent of readdirSync(stagingDir, { withFileTypes: true })) {
    if (!ent.isFile() || !/^logo\.[a-z0-9]+$/i.test(ent.name)) continue;
    const abs = join(stagingDir, ent.name);
    rmSync(abs, { force: true });
    removed.push(abs);
  }
  return removed;
}

function findStagedLogoFile(stagingDir) {
  if (!existsSync(stagingDir)) return null;
  for (const ent of readdirSync(stagingDir, { withFileTypes: true })) {
    if (ent.isFile() && /^logo\.[a-z0-9]+$/i.test(ent.name)) {
      return { name: ent.name, abs: join(stagingDir, ent.name) };
    }
  }
  return null;
}

function decodeUploadBuffer(fileName, dataBase64, maxBytes = 8 * 1024 * 1024) {
  const rawBase64 = String(dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!rawBase64) {
    throw new Error('上传文件内容为空');
  }
  const buf = Buffer.from(rawBase64, 'base64');
  const limit = Number(maxBytes) > 0 ? Number(maxBytes) : 8 * 1024 * 1024;
  if (buf.length > limit) {
    throw new Error(`单个文件大小不能超过 ${Math.round(limit / (1024 * 1024))}MB`);
  }
  const safeBase =
    String(fileName || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^\.+/, '')
      .slice(0, 80) || 'asset.bin';
  const extMatch = safeBase.match(/\.[a-zA-Z0-9]{1,8}$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.png';
  return { buf, safeBase, ext };
}

/**
 * 站点工程尚未创建时，将 Logo 写入暂存目录；蓝图里仍记最终路径 `seed/media/logo.ext`。
 */
export function saveStagedSiteLogo(siteKeyRaw, { fileName = '', dataBase64 = '' }, sitesDirOverride = '') {
  const { siteKey, dir } = resolveStagingSiteDir(siteKeyRaw, sitesDirOverride);
  const { buf, ext } = decodeUploadBuffer(fileName, dataBase64);
  mkdirSync(dir, { recursive: true });
  clearStagedLogoFiles(dir);
  const targetName = `logo${ext}`;
  writeFileSync(join(dir, targetName), buf);
  return {
    ok: true,
    kind: 'logo',
    staged: true,
    name: targetName,
    relPath: `seed/media/${targetName}`,
    publicUrl: `/api/sites/${encodeURIComponent(siteKey)}/staged-logo`,
    size: buf.length,
  };
}

/** 清除建站前暂存 Logo（站点目录不存在时也可调用） */
export function removeStagedSiteLogo(siteKeyRaw, sitesDirOverride = '') {
  const { siteKey, dir } = resolveStagingSiteDir(siteKeyRaw, sitesDirOverride);
  const removedAbs = clearStagedLogoFiles(dir);
  if (existsSync(dir)) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
  return {
    ok: true,
    staged: true,
    removed: removedAbs.map((p) => p.replace(/\\/g, '/')),
    siteKey,
  };
}

/**
 * 站点标识在向导中被修改时，迁移暂存 Logo 目录，避免创建时找不到文件。
 */
export function relocateStagedSiteLogo(fromKeyRaw, toKeyRaw, sitesDirOverride = '') {
  let fromKey;
  let toKey;
  try {
    fromKey = sanitizeSiteKey(fromKeyRaw);
    toKey = sanitizeSiteKey(toKeyRaw);
  } catch {
    return { ok: false, moved: false };
  }
  if (!fromKey || !toKey || fromKey === toKey) {
    return { ok: true, moved: false, fromKey, toKey };
  }
  const root = resolveStagingRoot(sitesDirOverride);
  const fromDir = join(root, fromKey);
  const toDir = join(root, toKey);
  if (!existsSync(fromDir)) {
    return { ok: true, moved: false, fromKey, toKey };
  }
  if (existsSync(toDir)) {
    clearStagedLogoFiles(toDir);
    rmSync(toDir, { recursive: true, force: true });
  }
  mkdirSync(root, { recursive: true });
  cpSync(fromDir, toDir, { recursive: true });
  rmSync(fromDir, { recursive: true, force: true });
  return { ok: true, moved: true, fromKey, toKey };
}

/**
 * 将暂存 Logo 写入站点 `seed/media` 与 `public`，并删除暂存目录。
 * @returns {string} 最终相对路径 `seed/media/logo.ext`，无暂存则返回空串
 */
export function promoteStagedLogoToSite(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const siteDir = join(sitesRoot, siteKey);
  if (!existsSync(siteDir)) return '';

  const { dir: stagingDir } = resolveStagingSiteDir(siteKey, sitesRoot);
  const staged = findStagedLogoFile(stagingDir);
  if (!staged) {
    if (existsSync(stagingDir)) {
      try {
        rmSync(stagingDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
    return '';
  }

  const seedMediaDir = join(siteDir, 'seed', 'media');
  const pubDir = join(siteDir, 'public');
  mkdirSync(seedMediaDir, { recursive: true });
  mkdirSync(pubDir, { recursive: true });
  clearSiteLogoFiles(siteDir);
  copyFileSync(staged.abs, join(seedMediaDir, staged.name));
  copyFileSync(staged.abs, join(pubDir, staged.name));
  // 只清 logo，保留 staging/materials 供业务资料迁入
  clearStagedLogoFiles(stagingDir);
  tryCleanupEmptyStagingDir(stagingDir);
  return `seed/media/${staged.name}`;
}

function tryCleanupEmptyStagingDir(stagingDir) {
  if (!existsSync(stagingDir)) return;
  try {
    const ents = readdirSync(stagingDir, { withFileTypes: true });
    if (ents.length === 0) {
      rmSync(stagingDir, { recursive: true, force: true });
      return;
    }
    const materialsDir = join(stagingDir, 'materials');
    const onlyEmptyMaterials =
      ents.length === 1 &&
      ents[0].isDirectory() &&
      ents[0].name === 'materials' &&
      (!existsSync(materialsDir) || readdirSync(materialsDir).length === 0);
    if (onlyEmptyMaterials) {
      rmSync(stagingDir, { recursive: true, force: true });
    }
  } catch {
    // ignore
  }
}

function removeMaterialFilesById(materialsDir, materialId) {
  const removed = [];
  if (!existsSync(materialsDir)) return removed;
  for (const ent of readdirSync(materialsDir, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    const withoutMd = ent.name.endsWith('.md') ? ent.name.slice(0, -3) : ent.name;
    const idOf = withoutMd.includes('.') ? withoutMd.replace(/\.[^.]+$/, '') : withoutMd;
    if (idOf === materialId) {
      rmSync(join(materialsDir, ent.name), { force: true });
      removed.push(ent.name);
    }
  }
  return removed;
}

function listMaterialDocsFromDir(materialsDir, relPrefix) {
  if (!existsSync(materialsDir)) return [];
  const docs = [];
  for (const ent of readdirSync(materialsDir, { withFileTypes: true })) {
    if (!ent.isFile() || ent.name.endsWith('.md')) continue;
    const id = ent.name.replace(/\.[^.]+$/, '');
    const mdName = `${ent.name}.md`;
    const mdAbs = join(materialsDir, mdName);
    const hasMd = existsSync(mdAbs);
    let chars = 0;
    if (hasMd) {
      try {
        chars = readFileSync(mdAbs, 'utf8').length;
      } catch {
        chars = 0;
      }
    }
    docs.push({
      id,
      name: ent.name.replace(/^\d+-/, ''),
      relPath: `${relPrefix}/${ent.name}`.replace(/\\/g, '/'),
      mdRelPath: hasMd ? `${relPrefix}/${mdName}`.replace(/\\/g, '/') : '',
      status: hasMd ? 'ok' : 'error',
      error: hasMd ? '' : '缺少转换后的 Markdown',
      chars,
    });
  }
  return docs;
}

/**
 * 将暂存业务资料迁入站点 `.webdesign/materials/`，并重建 content-brief.md。
 */
export function promoteStagedMaterialsToSite(siteKeyRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const sitesRoot = resolveSitesRoot(sitesDirOverride);
  const siteDir = join(sitesRoot, siteKey);
  if (!existsSync(siteDir)) {
    return { ok: false, materialDocs: [] };
  }
  const { dir: stagingDir } = resolveStagingSiteDir(siteKey, sitesRoot);
  const stagedMaterials = join(stagingDir, 'materials');
  const destDir = join(siteDir, '.webdesign', 'materials');
  mkdirSync(destDir, { recursive: true });

  if (existsSync(stagedMaterials)) {
    for (const ent of readdirSync(stagedMaterials, { withFileTypes: true })) {
      if (!ent.isFile()) continue;
      copyFileSync(join(stagedMaterials, ent.name), join(destDir, ent.name));
    }
    try {
      rmSync(stagedMaterials, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  const materialDocs = listMaterialDocsFromDir(destDir, '.webdesign/materials');
  rebuildContentBrief(siteDir, materialDocs, '');
  tryCleanupEmptyStagingDir(stagingDir);
  return { ok: true, materialDocs };
}

/**
 * 上传业务资料：本地 anydoc 转 Markdown，建站前写入 staging。
 */
export async function saveUploadedMaterialDoc(
  siteKeyRaw,
  { fileName = '', dataBase64 = '' },
  sitesDirOverride = '',
) {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  if (!isAllowedMaterialExt(fileName)) {
    throw new Error('不支持的文件格式。请上传 Word / Excel / PPT / PDF / CSV / ODT / RTF / EPUB / Markdown。');
  }
  const { buf, safeBase, ext } = decodeUploadBuffer(fileName, dataBase64, MATERIAL_MAX_BYTES);
  const stamped = `${Date.now()}-${safeBase}`;
  const exists = siteProjectExists(siteKey, sitesDirOverride);

  let materialsDir;
  let relPrefix;
  let siteDirForBrief = '';
  if (exists) {
    const detail = getSiteDetail(siteKey, sitesDirOverride);
    siteDirForBrief = detail.path;
    materialsDir = join(detail.path, '.webdesign', 'materials');
    relPrefix = '.webdesign/materials';
    const existing = listMaterialDocsFromDir(materialsDir, relPrefix);
    if (existing.length >= MATERIAL_MAX_COUNT) {
      throw new Error(`每站最多上传 ${MATERIAL_MAX_COUNT} 份业务资料`);
    }
  } else {
    const { dir: stagingDir } = resolveStagingSiteDir(siteKey, sitesDirOverride);
    materialsDir = join(stagingDir, 'materials');
    relPrefix = `.webdesign-staging/${siteKey}/materials`;
    const existing = listMaterialDocsFromDir(materialsDir, 'materials');
    if (existing.length >= MATERIAL_MAX_COUNT) {
      throw new Error(`每站最多上传 ${MATERIAL_MAX_COUNT} 份业务资料`);
    }
  }

  mkdirSync(materialsDir, { recursive: true });
  const absOriginal = join(materialsDir, stamped);
  writeFileSync(absOriginal, buf);

  let markdown = '';
  let chars = 0;
  let status = 'ok';
  let error = '';
  try {
    const parsed = await parseDocumentToMarkdown(absOriginal, ext);
    markdown = parsed.markdown;
    chars = parsed.chars;
    writeFileSync(`${absOriginal}.md`, `${markdown}\n`, 'utf8');
  } catch (err) {
    status = 'error';
    error = err instanceof Error ? err.message : String(err);
    try {
      rmSync(absOriginal, { force: true });
    } catch {
      // ignore
    }
    throw new Error(error);
  }

  const doc = {
    id: stamped.replace(/\.[^.]+$/, ''),
    name: safeBase,
    relPath: `${relPrefix}/${stamped}`.replace(/\\/g, '/'),
    mdRelPath: `${relPrefix}/${stamped}.md`.replace(/\\/g, '/'),
    status,
    error,
    chars,
    staged: !exists,
  };

  if (exists && siteDirForBrief) {
    const docs = listMaterialDocsFromDir(materialsDir, '.webdesign/materials');
    const bp = readSiteBlueprint(siteDirForBrief, siteKey);
    rebuildContentBrief(siteDirForBrief, docs, bp.realBusinessMaterials || '');
  }

  return {
    ok: true,
    kind: 'material',
    staged: !exists,
    ...doc,
    size: buf.length,
  };
}

/**
 * 删除一份业务资料并重建 brief。
 */
export function removeMaterialDoc(siteKeyRaw, materialIdRaw, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const materialId = String(materialIdRaw || '').trim();
  if (!materialId) throw new Error('缺少材料 id');

  if (!siteProjectExists(siteKey, sitesDirOverride)) {
    const { dir: stagingDir } = resolveStagingSiteDir(siteKey, sitesDirOverride);
    const materialsDir = join(stagingDir, 'materials');
    const removed = removeMaterialFilesById(materialsDir, materialId);
    const materialDocs = listMaterialDocsFromDir(materialsDir, 'materials');
    return { ok: true, removed, materialDocs, staged: true };
  }

  const detail = getSiteDetail(siteKey, sitesDirOverride);
  const materialsDir = join(detail.path, '.webdesign', 'materials');
  const removed = removeMaterialFilesById(materialsDir, materialId);
  const materialDocs = listMaterialDocsFromDir(materialsDir, '.webdesign/materials');
  const bp = readSiteBlueprint(detail.path, detail.siteKey);
  rebuildContentBrief(detail.path, materialDocs, bp.realBusinessMaterials || '');
  const nextBp = saveSiteBlueprint(detail.path, detail.siteKey, {
    materialDocs,
    contentSourceMode:
      materialDocs.length > 0 || String(bp.realBusinessMaterials || '').trim()
        ? bp.contentSourceMode || 'materials'
        : 'agent',
  });
  return { ok: true, removed, materialDocs, blueprint: nextBp, staged: false };
}

/** 解析暂存 Logo 绝对路径（供预览 API） */
export function resolveStagedLogoAbsPath(siteKeyRaw, sitesDirOverride = '') {
  const { dir } = resolveStagingSiteDir(siteKeyRaw, sitesDirOverride);
  const staged = findStagedLogoFile(dir);
  return staged?.abs || null;
}

/** 删除 seed/media 与 public 下所有 logo.* 文件，返回已删除相对路径 */
function clearSiteLogoFiles(siteDir) {
  const removed = [];
  for (const relDir of ['public', join('seed', 'media')]) {
    const dir = join(siteDir, relDir);
    if (!existsSync(dir)) continue;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isFile() || !/^logo\.[a-z0-9]+$/i.test(ent.name)) continue;
      const abs = join(dir, ent.name);
      rmSync(abs, { force: true });
      removed.push(join(relDir, ent.name).replace(/\\/g, '/'));
    }
  }
  return removed;
}

/**
 * 清除站点 Logo：删除落盘文件，并清空蓝图 logoPath。
 * 若站点尚未创建，则清除暂存 Logo。
 */
export function removeSiteLogo(siteKeyRaw, sitesDirOverride = '') {
  if (!siteProjectExists(siteKeyRaw, sitesDirOverride)) {
    return removeStagedSiteLogo(siteKeyRaw, sitesDirOverride);
  }

  const detail = getSiteDetail(siteKeyRaw, sitesDirOverride);
  const removed = clearSiteLogoFiles(detail.path);
  // 同时清掉可能残留的暂存，避免后续创建/重建误迁入
  removeStagedSiteLogo(detail.siteKey, sitesDirOverride);
  const blueprint = saveSiteBlueprint(detail.path, detail.siteKey, { logoPath: '' });

  // 同步清掉 site.config.json 中的品牌 logo 引用
  const siteCfgFile = join(detail.path, 'src', 'data', 'site.config.json');
  if (existsSync(siteCfgFile)) {
    const cfg = readJsonSafe(siteCfgFile, {});
    if (cfg?.brand && typeof cfg.brand === 'object') {
      writeJsonPretty(siteCfgFile, {
        ...cfg,
        brand: { ...cfg.brand, logo: '' },
      });
    }
  }

  return { ok: true, removed, blueprint };
}

/**
 * 保存站点 Logo / 业务资料 / 参考附件（Base64 上传落盘）。
 * 站点尚未创建时：logo 与 material 可暂存，建站后自动迁入。
 */
export async function saveUploadedSiteAsset(siteKeyRaw, { kind = 'attachment', fileName = '', dataBase64 = '' }, sitesDirOverride = '') {
  const siteKey = sanitizeSiteKey(siteKeyRaw);
  const uploadKind = String(kind || 'attachment').trim() || 'attachment';

  if (uploadKind === 'material') {
    return saveUploadedMaterialDoc(siteKey, { fileName, dataBase64 }, sitesDirOverride);
  }

  if (!siteProjectExists(siteKey, sitesDirOverride)) {
    if (uploadKind !== 'logo') {
      throw new Error('站点尚未创建，仅支持上传品牌 Logo 或业务资料（将暂存至建站后自动迁入）');
    }
    return saveStagedSiteLogo(siteKey, { fileName, dataBase64 }, sitesDirOverride);
  }

  const detail = getSiteDetail(siteKey, sitesDirOverride);
  const { buf, safeBase, ext } = decodeUploadBuffer(fileName, dataBase64);

  if (kind === 'logo') {
    const seedMediaDir = join(detail.path, 'seed', 'media');
    const pubDir = join(detail.path, 'public');
    mkdirSync(seedMediaDir, { recursive: true });
    mkdirSync(pubDir, { recursive: true });
    // 更换扩展名时清掉旧 logo.*，避免残留垃圾文件
    clearSiteLogoFiles(detail.path);
    removeStagedSiteLogo(detail.siteKey, sitesDirOverride);
    const targetName = `logo${ext}`;
    writeFileSync(join(seedMediaDir, targetName), buf);
    writeFileSync(join(pubDir, targetName), buf);
    return {
      ok: true,
      kind: 'logo',
      staged: false,
      name: targetName,
      relPath: `seed/media/${targetName}`,
      publicUrl: `/${targetName}`,
      size: buf.length,
    };
  }

  const uploadDir = join(detail.path, '.webdesign', 'uploads');
  mkdirSync(uploadDir, { recursive: true });
  const stamped = `${Date.now()}-${safeBase}`;
  const relPath = `.webdesign/uploads/${stamped}`;
  writeFileSync(join(uploadDir, stamped), buf);
  return {
    ok: true,
    kind: 'attachment',
    name: safeBase,
    relPath,
    // 会话内可预览/下载的 Studio API 地址
    publicUrl: `/api/sites/${encodeURIComponent(detail.siteKey)}/asset?path=${encodeURIComponent(relPath)}`,
    size: buf.length,
  };
}
