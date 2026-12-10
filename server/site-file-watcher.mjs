/**
 * 站点 src/ 与 seed/ 目录文件变更监听管理（驱动预览热刷新与构建期文件落地实时反馈）。
 */
import { existsSync, watch } from 'node:fs';
import { join } from 'node:path';

/** @type {Map<string, { watchers: import('node:fs').FSWatcher[], timer: any }>} */
const siteWatchers = new Map();

export function ensureSiteFileWatcher(siteKey, siteDir, onFileChanged) {
  if (siteWatchers.has(siteKey)) return;
  const watchers = [];
  const state = { watchers, timer: null };

  const triggerReload = (relFolder, filename) => {
    if (!filename) return;
    const clean = String(filename).replace(/\\/g, '/');
    if (clean.includes('node_modules') || clean.startsWith('.')) return;
    const relFile = `${relFolder}/${clean}`;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      onFileChanged(relFile);
    }, 350);
  };

  for (const sub of ['src', 'seed']) {
    const target = join(siteDir, sub);
    if (!existsSync(target)) continue;
    try {
      const w = watch(target, { recursive: true }, (_ev, fname) => triggerReload(sub, fname));
      w.on('error', () => {});
      watchers.push(w);
    } catch {
      // ignore
    }
  }
  siteWatchers.set(siteKey, state);
}

export function closeSiteFileWatcher(siteKey) {
  const entry = siteWatchers.get(siteKey);
  if (!entry) return;
  if (entry.timer) clearTimeout(entry.timer);
  for (const w of entry.watchers) {
    try {
      w.close();
    } catch {
      // ignore
    }
  }
  siteWatchers.delete(siteKey);
}
