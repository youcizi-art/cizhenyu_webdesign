/**
 * sites/（建站工作区）与 object/（运营工作区）双向资产流转桥：
 * 1. Object -> Site：列出已有 object 运营项目并提取 SITE.md / 调研工件摘要注入建站蓝图；
 * 2. Site -> Object：站点部署上线后一键在 {workRoot}/object/{siteKey} 创建或更新运营项目元数据。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export function resolveObjectRoot(objectDirOverride = '', sitesDirOverride = '') {
  if (objectDirOverride && objectDirOverride.trim()) {
    return resolve(objectDirOverride.trim());
  }
  const workRoot = String(process.env.CIZHENYU_WORK_ROOT || '').trim();
  if (workRoot) {
    return resolve(join(workRoot, 'object'));
  }
  if (sitesDirOverride && sitesDirOverride.trim()) {
    return resolve(join(sitesDirOverride.trim(), '..', 'object'));
  }
  return '';
}

export function listObjectProjectsSafe(objectDirOverride = '', sitesDirOverride = '') {
  const root = resolveObjectRoot(objectDirOverride, sitesDirOverride);
  if (!root || !existsSync(root)) return [];
  const out = [];
  try {
    for (const ent of readdirSync(root, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('.') || ent.name === 'default') continue;
      const projDir = join(root, ent.name);
      let meta = {};
      const metaPath = join(projDir, 'project.json');
      if (existsSync(metaPath)) {
        try {
          meta = JSON.parse(readFileSync(metaPath, 'utf8'));
        } catch {
          meta = {};
        }
      }
      out.push({
        id: ent.name,
        folderName: ent.name,
        displayName: meta.displayName || ent.name,
        siteKey: meta.siteKey || ent.name,
        siteOrigin: meta.siteOrigin || null,
        cmsLinked: Boolean(meta.cmsLinked),
      });
    }
  } catch {
    return [];
  }
  out.sort((a, b) => a.folderName.localeCompare(b.folderName));
  return out;
}

/**
 * 读取指定 object 项目的 SITE.md 与 artifacts 关键词/定位摘要，用于建站蓝图反向赋能。
 */
export function readObjectProjectResearchSummary(projectId, objectDirOverride = '', sitesDirOverride = '') {
  const pid = String(projectId || '').trim();
  if (!pid || /[\\/]/.test(pid) || pid.startsWith('.')) return '';
  const root = resolveObjectRoot(objectDirOverride, sitesDirOverride);
  if (!root) return '';
  const projDir = join(root, pid);
  if (!existsSync(projDir)) return '';

  const chunks = [];
  const siteMd = join(projDir, 'SITE.md');
  if (existsSync(siteMd)) {
    try {
      chunks.push(`### 运营项目基础档案 (${pid}/SITE.md)\n${readFileSync(siteMd, 'utf8').slice(0, 1400)}`);
    } catch {
      // ignore
    }
  }

  // 扫描 artifacts/pool 下最新文本/JSON 工件前段作为关键词与定位参考
  const poolDir = join(projDir, 'artifacts', 'pool');
  if (existsSync(poolDir)) {
    try {
      const files = readdirSync(poolDir).filter((f) => /\.(md|json|txt)$/i.test(f)).slice(0, 3);
      for (const f of files) {
        const content = readFileSync(join(poolDir, f), 'utf8').slice(0, 800);
        chunks.push(`### 运营工件片段 (${f})\n${content}`);
      }
    } catch {
      // ignore
    }
  }
  return chunks.join('\n\n');
}

/**
 * 站点上线后一键孵化/更新 {workRoot}/object/{siteKey} 运营项目，无缝衔接 GEO/SEO 日常增长。
 */
export function syncSiteToObjectProject(
  { siteKey, displayName, siteOrigin = '', cmsLinked = false },
  objectDirOverride = '',
  sitesDirOverride = '',
) {
  const root = resolveObjectRoot(objectDirOverride, sitesDirOverride);
  if (!root) {
    throw new Error('未能解析工作根目录下的 object/ 路径');
  }
  const folder = String(siteKey || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '_');
  if (!folder) throw new Error('无效的站点标识');

  const projDir = join(root, folder);
  mkdirSync(projDir, { recursive: true });

  const metaPath = join(projDir, 'project.json');
  let existing = {};
  if (existsSync(metaPath)) {
    try {
      existing = JSON.parse(readFileSync(metaPath, 'utf8'));
    } catch {
      existing = {};
    }
  }
  const cleanOrigin = String(siteOrigin || existing.siteOrigin || '').trim().replace(/\/+$/, '');
  const meta = {
    version: 1,
    siteKey: folder.replace(/-/g, '_'),
    siteOrigin: cleanOrigin || null,
    displayName: displayName || existing.displayName || folder,
    cmsLinked: Boolean(cmsLinked || existing.cmsLinked),
  };
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  const siteMdPath = join(projDir, 'SITE.md');
  const md = `# ${meta.displayName}\n\n- **项目标识**：\`${meta.siteKey}\`（目录 \`${folder}\`）\n- **关联站点 URL**：${meta.siteOrigin || '（未设置）'}\n- **来源**：由 WebDesign Studio 自动孵化同步\n`;
  writeFileSync(siteMdPath, md, 'utf8');

  return {
    ok: true,
    objectProjectId: folder,
    path: projDir.replace(/\\/g, '/'),
    meta,
  };
}
