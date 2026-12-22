/**
 * @cizhenyu/workbench-embeds/agent-checkpoint
 * Node 侧工作区文件快照（不依赖用户 Git；勿在浏览器打包入口引用）。
 *
 * 宿主传入 rootDir + include/exclude；快照落在 storeDir（默认 root/.agent-checkpoints）。
 * 存储：blobs/<sha256> 内容寻址 + snaps/<id>.json 清单。
 */
import {
  createHash,
  randomBytes,
} from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const DEFAULT_EXCLUDE = [
  'node_modules/',
  '.git/',
  'dist/',
  '.astro/',
  '.wrangler/',
  '.agent-checkpoints/',
  '.webdesign/',
  'miniflare-*/',
];

function toPosix(p) {
  return String(p || '').split(sep).join('/');
}

function normalizeRel(p) {
  return toPosix(p).replace(/^\.\/+/, '').replace(/^\/+/, '');
}

function patternToRegExp(pattern) {
  const raw = String(pattern || '').trim();
  if (!raw) return null;
  const escaped = raw
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '§DOUBLE§')
    .replace(/\*/g, '[^/]*')
    .replace(/§DOUBLE§/g, '.*');
  const withDir = escaped.endsWith('/') ? `${escaped}.*` : escaped;
  return new RegExp(`^${withDir}$`);
}

function matchesAny(relPath, patterns) {
  const path = normalizeRel(relPath);
  for (const pat of patterns) {
    const re = patternToRegExp(pat);
    if (!re) continue;
    if (re.test(path)) return true;
    // 目录前缀：排除 "node_modules/" 时也排除其下所有文件
    const dirPat = String(pat).endsWith('/') ? String(pat).slice(0, -1) : null;
    if (dirPat && (path === dirPat || path.startsWith(`${dirPat}/`))) return true;
  }
  return false;
}

function ensureDir(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function shortId() {
  return `cp_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

function resolveStoreDir(rootDir, storeDir) {
  return storeDir ? storeDir : join(rootDir, '.agent-checkpoints');
}

function readJsonSafe(path, fallback = null) {
  try {
    if (!existsSync(path)) return fallback;
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(path, data) {
  ensureDir(dirname(path));
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function walkFiles(rootDir, include, exclude, out = [], base = '') {
  const abs = base ? join(rootDir, base) : rootDir;
  let entries;
  try {
    entries = readdirSync(abs, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    const rel = normalizeRel(base ? `${base}/${ent.name}` : ent.name);
    if (matchesAny(rel, exclude) || matchesAny(`${rel}/`, exclude)) continue;
    const full = join(rootDir, rel);
    if (ent.isDirectory()) {
      walkFiles(rootDir, include, exclude, out, rel);
      continue;
    }
    if (!ent.isFile()) continue;
    if (include.length > 0 && !matchesAny(rel, include)) continue;
    out.push(rel);
  }
  return out;
}

function collectFileMap(rootDir, include, exclude) {
  const files = walkFiles(rootDir, include, exclude);
  /** @type {Record<string, string>} */
  const map = {};
  for (const rel of files) {
    try {
      const buf = readFileSync(join(rootDir, rel));
      map[rel] = sha256Buffer(buf);
    } catch {
      // skip unreadable
    }
  }
  return map;
}

function digestOfMap(fileMap) {
  const lines = Object.keys(fileMap)
    .sort()
    .map((p) => `${p}:${fileMap[p]}`);
  return sha256Buffer(Buffer.from(lines.join('\n'), 'utf8'));
}

function writeBlob(storeDir, sha, absPath) {
  const blobPath = join(storeDir, 'blobs', sha.slice(0, 2), sha);
  if (existsSync(blobPath)) return;
  ensureDir(dirname(blobPath));
  writeFileSync(blobPath, readFileSync(absPath));
}

function readBlob(storeDir, sha) {
  const blobPath = join(storeDir, 'blobs', sha.slice(0, 2), sha);
  if (!existsSync(blobPath)) {
    throw new Error(`快照内容缺失：blob ${sha.slice(0, 12)}`);
  }
  return readFileSync(blobPath);
}

function loadSnap(storeDir, id) {
  const snapPath = join(storeDir, 'snaps', `${id}.json`);
  const snap = readJsonSafe(snapPath, null);
  if (!snap || !snap.id) {
    throw new Error(`未找到工作区快照 ${id}`);
  }
  return snap;
}

function updateIndex(storeDir, entry, keepLast) {
  const indexPath = join(storeDir, 'index.json');
  const index = readJsonSafe(indexPath, { snaps: [] }) || { snaps: [] };
  const snaps = Array.isArray(index.snaps) ? index.snaps.filter((s) => s && s.id !== entry.id) : [];
  snaps.unshift({
    id: entry.id,
    label: entry.label,
    createdAt: entry.createdAt,
    digest: entry.digest,
    fileCount: Object.keys(entry.files || {}).length,
  });
  const limited = typeof keepLast === 'number' && keepLast > 0 ? snaps.slice(0, keepLast) : snaps;
  const dropped = snaps.slice(limited.length);
  writeJson(indexPath, { snaps: limited, updatedAt: new Date().toISOString() });
  for (const d of dropped) {
    try {
      unlinkSync(join(storeDir, 'snaps', `${d.id}.json`));
    } catch {
      // ignore
    }
  }
  return limited;
}

function resolveOptions(options = {}) {
  const rootDir = String(options.rootDir || '').trim();
  if (!rootDir || !existsSync(rootDir)) {
    throw new Error('工作区目录不存在，无法创建快照');
  }
  const storeDir = resolveStoreDir(rootDir, options.storeDir);
  const include = Array.isArray(options.include) ? options.include.map(String) : [];
  const exclude = [
    ...DEFAULT_EXCLUDE,
    ...(Array.isArray(options.exclude) ? options.exclude.map(String) : []),
  ];
  // 始终排除 store 自身（相对 root 的路径）
  const storeRel = normalizeRel(relative(rootDir, storeDir));
  if (storeRel && !storeRel.startsWith('..')) {
    exclude.push(storeRel.endsWith('/') ? storeRel : `${storeRel}/`);
  }
  return {
    rootDir,
    storeDir,
    include,
    exclude,
    keepLast: options.keepLast ?? 40,
    label: String(options.label || 'agent update').replace(/[\r\n"]/g, ' ').slice(0, 72),
    parentId: options.parentId ? String(options.parentId) : null,
  };
}

/**
 * 创建工作区快照。返回 { id, digest, label, createdAt, fileCount, unchanged? }
 * 若提供 reuseIfUnchangedOf 且内容摘要相同，可复用该 id（仍返回同一结构）。
 */
export function createWorkspaceCheckpoint(options = {}) {
  try {
    const opts = resolveOptions(options);
    ensureDir(join(opts.storeDir, 'blobs'));
    ensureDir(join(opts.storeDir, 'snaps'));

    const files = collectFileMap(opts.rootDir, opts.include, opts.exclude);
    const digest = digestOfMap(files);

    if (options.reuseIfUnchangedOf) {
      try {
        const prev = loadSnap(opts.storeDir, String(options.reuseIfUnchangedOf));
        if (prev.digest === digest) {
          return {
            id: prev.id,
            hash: prev.id,
            digest,
            label: prev.label,
            createdAt: prev.createdAt,
            fileCount: Object.keys(prev.files || {}).length,
            unchanged: true,
          };
        }
      } catch {
        // fall through to create
      }
    }

    for (const [rel, sha] of Object.entries(files)) {
      writeBlob(opts.storeDir, sha, join(opts.rootDir, rel));
    }

    const id = shortId();
    const createdAt = new Date().toISOString();
    const snap = {
      id,
      label: opts.label,
      createdAt,
      digest,
      parentId: opts.parentId,
      files,
    };
    writeJson(join(opts.storeDir, 'snaps', `${id}.json`), snap);
    updateIndex(opts.storeDir, snap, opts.keepLast);

    return {
      id,
      hash: id,
      digest,
      label: opts.label,
      createdAt,
      fileCount: Object.keys(files).length,
      unchanged: false,
    };
  } catch {
    return null;
  }
}

/**
 * 恢复工作区到指定快照：写回清单文件，并删除受管路径下快照中不存在的文件。
 * 默认先打 auto-backup。
 */
export function restoreWorkspaceCheckpoint(options = {}) {
  const id = String(options.id || options.hash || '').trim();
  if (!id) throw new Error('无效的快照版本号');
  const opts = resolveOptions(options);
  const snap = loadSnap(opts.storeDir, id);

  let backupId = null;
  if (options.autoBackup !== false) {
    const backup = createWorkspaceCheckpoint({
      ...options,
      label: `auto-backup before restore ${id}`,
      parentId: id,
    });
    backupId = backup?.id || null;
  }

  const targetFiles = snap.files || {};
  const current = collectFileMap(opts.rootDir, opts.include, opts.exclude);

  for (const [rel, sha] of Object.entries(targetFiles)) {
    const abs = join(opts.rootDir, rel);
    const curSha = current[rel];
    if (curSha === sha && existsSync(abs)) continue;
    ensureDir(dirname(abs));
    writeFileSync(abs, readBlob(opts.storeDir, sha));
  }

  for (const rel of Object.keys(current)) {
    if (targetFiles[rel]) continue;
    try {
      unlinkSync(join(opts.rootDir, rel));
    } catch {
      // ignore
    }
  }

  return {
    ok: true,
    restoredTo: id,
    newHead: backupId || id,
    backupId,
  };
}

/**
 * Diff：默认对比「当前工作区 ↔ 目标快照」（回退前预览）。
 * 若传入 baseId，则对比 base ↔ target（回合内变更）。
 */
export function getWorkspaceCheckpointDiff(options = {}) {
  const id = String(options.id || options.hash || '').trim();
  if (!id) throw new Error('无效的快照版本号');
  const opts = resolveOptions(options);
  const snap = loadSnap(opts.storeDir, id);

  let baseMap;
  let subject;
  if (options.baseId) {
    const base = loadSnap(opts.storeDir, String(options.baseId));
    baseMap = base.files || {};
    subject = `${base.label || options.baseId} → ${snap.label || id}`;
  } else if (snap.parentId) {
    try {
      const parent = loadSnap(opts.storeDir, snap.parentId);
      baseMap = parent.files || {};
      subject = snap.label || id;
    } catch {
      baseMap = collectFileMap(opts.rootDir, opts.include, opts.exclude);
      subject = `当前工作区 ↔ ${snap.label || id}`;
    }
  } else {
    baseMap = collectFileMap(opts.rootDir, opts.include, opts.exclude);
    subject = `当前工作区 ↔ ${snap.label || id}`;
  }

  const targetMap = snap.files || {};
  const allPaths = new Set([...Object.keys(baseMap), ...Object.keys(targetMap)]);
  const files = [];
  const patchParts = [];

  for (const rel of [...allPaths].sort()) {
    const a = baseMap[rel];
    const b = targetMap[rel];
    if (a === b) continue;
    let status = 'M';
    if (!a && b) status = 'A';
    else if (a && !b) status = 'D';
    files.push({ status, path: rel });

    if (status === 'A') {
      patchParts.push(`--- /dev/null\n+++ b/${rel}\n@@ 新增文件 @@\n`);
    } else if (status === 'D') {
      patchParts.push(`--- a/${rel}\n+++ /dev/null\n@@ 已删除 @@\n`);
    } else {
      patchParts.push(`--- a/${rel}\n+++ b/${rel}\n@@ 内容已变更 @@\n`);
    }
  }

  const rawPatch = patchParts.join('\n');
  const maxPatchLen = 14000;
  const patch =
    rawPatch.length > maxPatchLen
      ? `${rawPatch.slice(0, maxPatchLen)}\n\n… (Diff 过长，已截断前 ${maxPatchLen} 字符)`
      : rawPatch;

  return {
    ok: true,
    hash: id,
    id,
    subject,
    date: snap.createdAt || '',
    files,
    patch,
    fileCount: files.length,
  };
}

/** 清理过期 snaps；blobs 惰性保留（未引用可后续扫）。 */
export function pruneWorkspaceCheckpoints(options = {}) {
  const opts = resolveOptions(options);
  const keepLast = options.keepLast ?? opts.keepLast ?? 40;
  const indexPath = join(opts.storeDir, 'index.json');
  const index = readJsonSafe(indexPath, { snaps: [] }) || { snaps: [] };
  const snaps = Array.isArray(index.snaps) ? index.snaps : [];
  const keep = snaps.slice(0, keepLast);
  const drop = snaps.slice(keepLast);
  for (const d of drop) {
    try {
      unlinkSync(join(opts.storeDir, 'snaps', `${d.id}.json`));
    } catch {
      // ignore
    }
  }
  writeJson(indexPath, { snaps: keep, updatedAt: new Date().toISOString() });
  return { ok: true, kept: keep.length, removed: drop.length };
}

export function ensureCheckpointStore(rootDir, storeDir) {
  if (!rootDir || !existsSync(rootDir)) return false;
  const dir = resolveStoreDir(rootDir, storeDir);
  ensureDir(join(dir, 'blobs'));
  ensureDir(join(dir, 'snaps'));
  return true;
}

export const AGENT_CHECKPOINT_DEFAULT_EXCLUDE = [...DEFAULT_EXCLUDE];
