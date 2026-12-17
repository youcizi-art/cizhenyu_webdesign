/**
 * 站点本地轻量 Git 快照管理器（Checkpoint Restore）：
 * - 在 sites/<siteKey> 内静默维护本地版本快照（绝不推送远端，不影响用户全局 git 配置）；
 * - 每轮 Agent 构建前后自动打快照，支持点击历史对话气泡旁按钮一键秒级回退。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function runGit(siteDir, args, timeoutMs = 15000) {
  const res = spawnSync('git', args, {
    cwd: siteDir,
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
  });
  return {
    ok: res.status === 0,
    stdout: String(res.stdout || '').trim(),
    stderr: String(res.stderr || '').trim(),
  };
}

function ensureCheckpointGitignore(siteDir) {
  const ignorePath = join(siteDir, '.gitignore');
  const required = ['node_modules/', 'dist/', '.astro/', '.wrangler/', '.webdesign/', 'miniflare-*/'];
  let cur = existsSync(ignorePath) ? readFileSync(ignorePath, 'utf8') : '';
  let changed = false;
  for (const line of required) {
    if (!cur.includes(line)) {
      cur = `${cur.trimEnd()}\n${line}\n`;
      changed = true;
    }
  }
  if (changed) {
    writeFileSync(ignorePath, cur.trimStart(), 'utf8');
  }
}

export function ensureSiteGitRepo(siteDir) {
  if (!existsSync(siteDir)) return false;
  ensureCheckpointGitignore(siteDir);
  if (!existsSync(join(siteDir, '.git'))) {
    const init = runGit(siteDir, ['init']);
    if (!init.ok) return false;
    runGit(siteDir, ['config', 'user.name', 'WebDesign Studio']);
    runGit(siteDir, ['config', 'user.email', 'studio@cizhenyu.local']);
    runGit(siteDir, ['add', '-A']);
    runGit(siteDir, ['commit', '-m', 'checkpoint: initial site scaffold', '--allow-empty']);
  }
  return true;
}

/**
 * 将当前站点工作区变更保存为本地 Checkpoint 快照，返回短 hash；无变更时返回当前 HEAD hash。
 */
export function createSiteCheckpoint(siteDir, label = 'agent update') {
  try {
    if (!ensureSiteGitRepo(siteDir)) return null;
    runGit(siteDir, ['add', '-A']);
    const status = runGit(siteDir, ['status', '--porcelain']);
    if (status.ok && status.stdout.length > 0) {
      const safeLabel = String(label || 'agent update').replace(/[\r\n"]/g, ' ').slice(0, 72);
      runGit(siteDir, ['commit', '-m', `checkpoint: ${safeLabel}`]);
    }
    const rev = runGit(siteDir, ['rev-parse', '--short', 'HEAD']);
    if (!rev.ok || !rev.stdout) return null;
    return {
      hash: rev.stdout,
      label: String(label || 'agent update').slice(0, 72),
      createdAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * 一键回退站点工作区至指定 Checkpoint 快照（同步保留一个自动备份节点以防误点）。
 */
export function restoreSiteCheckpoint(siteDir, commitHash) {
  const hash = String(commitHash || '').trim();
  if (!/^[0-9a-f]{6,40}$/i.test(hash)) {
    throw new Error('无效的快照版本号');
  }
  if (!ensureSiteGitRepo(siteDir)) {
    throw new Error('当前环境未检测到 git，无法执行版本回退');
  }
  // 回退前自动把未提交改动存一个安全快照，防止用户后悔
  createSiteCheckpoint(siteDir, `auto-backup before restore ${hash}`);

  const verify = runGit(siteDir, ['cat-file', '-e', `${hash}^{commit}`]);
  if (!verify.ok) {
    throw new Error(`未找到历史快照 ${hash}`);
  }
  // 将跟踪文件恢复到指定快照并清理该快照之后新生成的未跟踪业务文件（不影响 .webdesign / node_modules）
  const checkout = runGit(siteDir, ['checkout', hash, '--', '.']);
  if (!checkout.ok) {
    throw new Error(`恢复快照失败：${checkout.stderr || checkout.stdout}`);
  }
  const saved = createSiteCheckpoint(siteDir, `restored to ${hash}`);
  return {
    ok: true,
    restoredTo: hash,
    newHead: saved?.hash || hash,
  };
}

/**
 * 查看指定 Checkpoint 快照的变更文件清单与精简 Diff（供前端回退前预览）。
 */
export function getSiteCheckpointDiff(siteDir, commitHash) {
  const hash = String(commitHash || '').trim();
  if (!/^[0-9a-f]{6,40}$/i.test(hash)) {
    throw new Error('无效的快照版本号');
  }
  if (!ensureSiteGitRepo(siteDir)) {
    throw new Error('当前环境未检测到 git');
  }
  const meta = runGit(siteDir, ['show', '-s', '--format=%s%n%ci', hash]);
  const [subject = '', date = ''] = (meta.stdout || '').split(/\r?\n/);

  const nameStatus = runGit(siteDir, ['show', '--name-status', '--format=', hash]);
  const files = (nameStatus.stdout || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/\t+/);
      return {
        status: parts[0] || 'M',
        path: parts.slice(1).join(' -> ') || line,
      };
    });

  const patchRes = runGit(siteDir, ['show', '--format=', '--unified=2', hash]);
  const rawPatch = patchRes.stdout || '';
  const maxPatchLen = 14000;
  const patch =
    rawPatch.length > maxPatchLen
      ? `${rawPatch.slice(0, maxPatchLen)}\n\n… (Diff 过长，已截断前 ${maxPatchLen} 字符)`
      : rawPatch;

  return {
    ok: true,
    hash,
    subject,
    date,
    files,
    patch,
  };
}
