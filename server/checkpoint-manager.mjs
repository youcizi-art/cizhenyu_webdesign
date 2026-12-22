/**
 * WebDesign 站点工作区快照适配层：
 * - 底层使用 embeds 模块 `@cizhenyu/workbench-embeds/agent-checkpoint`（纯文件快照，不依赖用户 Git）；
 * - 本文件只负责站点路径约定（storeDir / exclude）与对外 API 形状兼容。
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveAgentCheckpointModule() {
  const candidates = [
    // 1) 本工具 vendoring（D: 运行副本优先自洽）
    join(__dirname, 'vendor/agent-checkpoint/index.mjs'),
    // 2) 同盘 workstage/embeds 源码
    join(__dirname, '../../../workstage/embeds/src/agent-checkpoint/index.mjs'),
    // 3) UI 依赖安装的 embeds 包
    join(__dirname, '../ui/node_modules/@cizhenyu/workbench-embeds/src/agent-checkpoint/index.mjs'),
  ];
  for (const abs of candidates) {
    if (existsSync(abs)) return abs;
  }
  try {
    const req = createRequire(import.meta.url);
    return req.resolve('@cizhenyu/workbench-embeds/agent-checkpoint');
  } catch {
    throw new Error(
      '未找到 @cizhenyu/workbench-embeds/agent-checkpoint：请确认 embeds 含 agent-checkpoint 模块，或 server/vendor 已同步',
    );
  }
}

const cp = await import(pathToFileURL(resolveAgentCheckpointModule()).href);

const SITE_EXCLUDE = [
  'node_modules/',
  'dist/',
  '.astro/',
  '.wrangler/',
  '.webdesign/',
  '.git/',
  '.agent-checkpoints/',
  'miniflare-*/',
];

function siteCheckpointOptions(siteDir, extra = {}) {
  return {
    rootDir: siteDir,
    storeDir: join(siteDir, '.webdesign', 'checkpoints'),
    exclude: SITE_EXCLUDE,
    keepLast: 40,
    ...extra,
  };
}

/** 确保快照目录就绪（站点创建时可选调用；真正拍快照会自动建目录）。 */
export function ensureSiteGitRepo(siteDir) {
  // 保留旧函数名，避免 site-manager 大面积改名；实现已不再依赖 Git。
  return cp.ensureCheckpointStore(siteDir, join(siteDir, '.webdesign', 'checkpoints'));
}

export function ensureSiteCheckpointStore(siteDir) {
  return ensureSiteGitRepo(siteDir);
}

/**
 * 创建站点工作区快照。
 * @returns {{ id: string, hash: string, digest: string, label: string, createdAt: string, unchanged?: boolean } | null}
 */
export function createSiteCheckpoint(siteDir, label = 'agent update', options = {}) {
  return cp.createWorkspaceCheckpoint(
    siteCheckpointOptions(siteDir, {
      label,
      parentId: options.parentId || null,
      reuseIfUnchangedOf: options.reuseIfUnchangedOf || null,
    }),
  );
}

export function restoreSiteCheckpoint(siteDir, checkpointId) {
  const id = String(checkpointId || '').trim();
  if (!id) throw new Error('无效的快照版本号');
  return cp.restoreWorkspaceCheckpoint(
    siteCheckpointOptions(siteDir, {
      id,
      autoBackup: true,
    }),
  );
}

export function getSiteCheckpointDiff(siteDir, checkpointId, baseId = null) {
  const id = String(checkpointId || '').trim();
  if (!id) throw new Error('无效的快照版本号');
  return cp.getWorkspaceCheckpointDiff(
    siteCheckpointOptions(siteDir, {
      id,
      baseId: baseId ? String(baseId) : null,
    }),
  );
}
