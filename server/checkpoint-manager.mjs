/**
 * WebDesign 站点工作区快照适配层：
 * - 底层使用通用 @cizhenyu/agent-checkpoint（纯文件快照，不依赖用户 Git）；
 * - 本文件只负责站点路径约定（storeDir / exclude）与对外 API 形状兼容。
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveAgentCheckpointModule() {
  const candidates = [
    // 1) 本工具 vendoring：运行副本（D:）无 workstage 时仍可用
    join(__dirname, 'vendor/agent-checkpoint/index.mjs'),
    // 2) 平台源码：workstage 权威包（其它工具 / 本地联调）
    join(__dirname, '../../../workstage/agent-checkpoint/index.mjs'),
  ];
  for (const abs of candidates) {
    if (existsSync(abs)) return abs;
  }
  // 最后尝试 node_modules 包名（若已 npm link / file: 安装）
  try {
    const req = createRequire(import.meta.url);
    return req.resolve('@cizhenyu/agent-checkpoint');
  } catch {
    throw new Error(
      '未找到 @cizhenyu/agent-checkpoint：请确认 workstage/agent-checkpoint 与 webdesign 同仓布局，或已安装该包',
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
