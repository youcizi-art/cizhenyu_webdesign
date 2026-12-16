/**
 * 所见即所得原地直改写回引擎（Direct Inline Editor Engine）：
 * - 全 8 套模板、所有页面、所有语种 100% 通用，0 Token 即时落盘 + Git Checkpoint 自动留档；
 * - 支持：
 *   1. mode = 'text'：优先精准写回对应语种的 seed/*.json（自动同步后续 CMS 灌库），未命中再按 Astro sourceFile:sourceLoc 精准写回源码；
 *   2. mode = 'link'：同时更新按钮/链接文案与跳转 href（支持 site.config.json 导航与源码 href）；
 *   3. mode = 'image'：支持本地上传图片至 seed/media/ 与 public/media/ 并写回 seed/*.json 或源码 img src；
 *   4. mode = 'section-move' / 'section-delete'：基于词法级 <section> 嵌套平衡解析器实现区块上移、下移与安全删除。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, normalize, resolve } from 'node:path';
import { createSiteCheckpoint } from './checkpoint-manager.mjs';

function normalizeWhitespace(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveSafeSiteFile(siteDir, rawSourceFile) {
  const raw = String(rawSourceFile || '').trim();
  if (!raw) return null;
  const siteRoot = resolve(siteDir);
  const candidate = normalize(raw.match(/^[a-zA-Z]:[\\/]|^\//) ? resolve(raw) : resolve(siteRoot, raw));
  const lowerRoot = siteRoot.toLowerCase();
  const lowerCand = candidate.toLowerCase();
  if (!lowerCand.startsWith(lowerRoot)) return null;
  if (!existsSync(candidate)) return null;
  return candidate;
}

/**
 * 在 seed/*.json 中按目标语种精准查找并替换文本或图片路径。
 */
function replaceInSeedFiles(siteDir, locale, oldVal, newVal, { isImage = false } = {}) {
  const seedDir = join(siteDir, 'seed');
  if (!existsSync(seedDir)) return null;
  const targetNorm = normalizeWhitespace(oldVal);
  if (!targetNorm) return null;

  const files = readdirSync(seedDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.json') && e.name !== 'seed.manifest.json')
    .map((e) => join(seedDir, e.name));

  for (const filePath of files) {
    let doc;
    try {
      doc = JSON.parse(readFileSync(filePath, 'utf8'));
    } catch {
      continue;
    }
    if (!doc || !Array.isArray(doc.items)) continue;

    let changed = false;
    const visitObject = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i += 1) {
          if (typeof obj[i] === 'string') {
            if (normalizeWhitespace(obj[i]) === targetNorm) {
              obj[i] = newVal;
              changed = true;
            }
          } else {
            visitObject(obj[i]);
          }
        }
        return;
      }
      for (const key of Object.keys(obj)) {
        const val = obj[key];
        if (typeof val === 'string') {
          if (isImage) {
            if (val.trim() === oldVal.trim() || val.endsWith(oldVal.trim())) {
              obj[key] = newVal;
              changed = true;
            }
          } else if (normalizeWhitespace(val) === targetNorm) {
            obj[key] = newVal;
            changed = true;
          } else if (val.includes(oldVal) && val.includes('<') && oldVal.length >= 6) {
            obj[key] = val.replace(oldVal, newVal);
            changed = true;
          }
        } else if (val && typeof val === 'object') {
          visitObject(val);
        }
      }
    };

    for (const item of doc.items) {
      const localesMap = item?.locales;
      if (!localesMap || typeof localesMap !== 'object') continue;
      const locKeys = locale && localesMap[locale] ? [locale] : Object.keys(localesMap);
      for (const lk of locKeys) {
        visitObject(localesMap[lk]);
        if (changed) break;
      }
      if (changed) break;
    }

    if (changed) {
      writeFileSync(filePath, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
      return filePath.slice(resolve(siteDir).length + 1).replace(/\\/g, '/');
    }
  }
  return null;
}

/**
 * 在源码文件中按 sourceLoc 行号优先精准替换，未命中行号时再做全文唯一匹配替换。
 */
function replaceInSourceFile(siteDir, sourceFile, sourceLoc, oldStr, newStr) {
  const absFile = resolveSafeSiteFile(siteDir, sourceFile);
  if (!absFile || !oldStr) return null;

  const raw = readFileSync(absFile, 'utf8');
  const lines = raw.split(/\r?\n/);
  const lineNum = Number.parseInt(String(sourceLoc || '').split(':')[0], 10);

  if (Number.isFinite(lineNum) && lineNum >= 1 && lineNum <= lines.length) {
    const start = Math.max(0, lineNum - 3);
    const end = Math.min(lines.length - 1, lineNum + 5);
    for (let i = start; i <= end; i += 1) {
      if (lines[i].includes(oldStr)) {
        lines[i] = lines[i].replace(oldStr, newStr);
        writeFileSync(absFile, lines.join('\n'), 'utf8');
        return absFile.slice(resolve(siteDir).length + 1).replace(/\\/g, '/');
      }
    }
  }

  // 回退：全文匹配（优先精确文本，其次忽略多余空格匹配）
  if (raw.includes(oldStr)) {
    const updated = raw.replace(oldStr, newStr);
    writeFileSync(absFile, updated, 'utf8');
    return absFile.slice(resolve(siteDir).length + 1).replace(/\\/g, '/');
  }

  const flexPattern = escapeRegExp(normalizeWhitespace(oldStr)).replace(/\s+/g, '\\s+');
  const re = new RegExp(flexPattern);
  if (re.test(raw)) {
    const updated = raw.replace(re, newStr);
    writeFileSync(absFile, updated, 'utf8');
    return absFile.slice(resolve(siteDir).length + 1).replace(/\\/g, '/');
  }

  return null;
}

/**
 * 更新 site.config.json 中的导航文案或链接地址。
 */
function updateNavigationInConfig(siteDir, locale, { oldText, newText, oldHref, newHref }) {
  const cfgPath = join(siteDir, 'src', 'data', 'site.config.json');
  if (!existsSync(cfgPath)) return null;
  let cfg;
  try {
    cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(cfg.navigation)) return null;

  const cleanOldHref = String(oldHref || '')
    .replace(new RegExp(`^/${escapeRegExp(locale || '')}(?=/|$)`), '')
    .trim() || '/';
  const cleanNewHref = String(newHref || '')
    .replace(new RegExp(`^/${escapeRegExp(locale || '')}(?=/|$)`), '')
    .trim();

  let changed = false;
  for (const item of cfg.navigation) {
    const labelMap = item.labels || {};
    const curLabel = labelMap[locale] || labelMap['en-US'] || '';
    const textHit = oldText && normalizeWhitespace(curLabel) === normalizeWhitespace(oldText);
    const hrefHit = oldHref && (item.href === oldHref || item.href === cleanOldHref);
    if (textHit || hrefHit) {
      if (newText && oldText && newText !== oldText) {
        item.labels = { ...labelMap, [locale || 'en-US']: newText };
        changed = true;
      }
      if (cleanNewHref && cleanNewHref !== item.href && newHref !== oldHref) {
        item.href = cleanNewHref;
        changed = true;
      }
      if (changed) break;
    }
  }
  if (changed) {
    writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
    return 'src/data/site.config.json';
  }
  return null;
}

/**
 * 词法级解析 .astro 文件中的所有顶层 <section>...</section> 源码片段（含起止偏移与行号）。
 */
function parseTopLevelSections(source) {
  const tokenRe = /<section\b[^>]*>|<\/section>/gi;
  const sections = [];
  let depth = 0;
  let startIdx = -1;
  let m;

  while ((m = tokenRe.exec(source)) !== null) {
    const tok = m[0].toLowerCase();
    if (tok.startsWith('<section')) {
      if (depth === 0) startIdx = m.index;
      depth += 1;
    } else {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && startIdx >= 0) {
        const endIdx = m.index + m[0].length;
        const startLine = source.slice(0, startIdx).split(/\r?\n/).length;
        sections.push({
          startIdx,
          endIdx,
          startLine,
          text: source.slice(startIdx, endIdx),
        });
        startIdx = -1;
      }
    }
  }
  return sections;
}

/**
 * 执行 <section> 区块上移、下移或删除。
 */
function mutateSectionOrder(siteDir, sourceFile, sourceLoc, action, fallbackIndex = -1) {
  const absFile = resolveSafeSiteFile(siteDir, sourceFile);
  if (!absFile) {
    throw new Error('未能定位该区块对应的页面源码文件（仅支持调整 .astro 页面内的 <section> 区块）');
  }
  const raw = readFileSync(absFile, 'utf8');
  const sections = parseTopLevelSections(raw);
  if (sections.length === 0) {
    throw new Error('当前源码文件中未检测到可排序的 <section> 区块');
  }

  const targetLine = Number.parseInt(String(sourceLoc || '').split(':')[0], 10);
  let idx = -1;
  if (Number.isFinite(targetLine) && targetLine > 0) {
    let bestDist = Number.POSITIVE_INFINITY;
    sections.forEach((sec, i) => {
      const dist = Math.abs(sec.startLine - targetLine);
      if (dist < bestDist) {
        bestDist = dist;
        idx = i;
      }
    });
  }
  if (idx < 0 && fallbackIndex >= 0 && fallbackIndex < sections.length) {
    idx = fallbackIndex;
  }
  if (idx < 0) {
    throw new Error('无法定位目标区块在源码中的索引位置');
  }

  let nextSource = raw;
  if (action === 'delete') {
    const target = sections[idx];
    nextSource = `${raw.slice(0, target.startIdx).trimEnd()}\n\n${raw.slice(target.endIdx).trimStart()}`;
  } else if (action === 'up' || action === 'down') {
    const swapIdx = action === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sections.length) {
      return {
        ok: true,
        changed: false,
        msg: action === 'up' ? '该区块已在最顶部' : '该区块已在最底部',
      };
    }
    const first = sections[Math.min(idx, swapIdx)];
    const second = sections[Math.max(idx, swapIdx)];
    nextSource =
      raw.slice(0, first.startIdx) +
      second.text +
      raw.slice(first.endIdx, second.startIdx) +
      first.text +
      raw.slice(second.endIdx);
  } else {
    throw new Error(`不支持的区块操作: ${action}`);
  }

  writeFileSync(absFile, nextSource, 'utf8');
  const rel = absFile.slice(resolve(siteDir).length + 1).replace(/\\/g, '/');
  return { ok: true, changed: true, targetFile: rel };
}

/**
 * 保存原地编辑上传的替换图片（双写至 seed/media/ 与 public/media/，开发预览与 CMS 灌库同时生效）。
 */
export function saveInlineUploadedImage(siteDir, { fileName = 'image.png', dataBase64 = '' }) {
  const rawBase64 = String(dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!rawBase64) throw new Error('上传图片内容为空');
  const buf = Buffer.from(rawBase64, 'base64');
  if (buf.length > 8 * 1024 * 1024) throw new Error('单张图片不能超过 8MB');

  const safeBase = String(fileName || 'image.png')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 60);
  const extMatch = safeBase.match(/\.(?:png|jpe?g|webp|svg|gif|avif)$/i);
  const finalName = `inline-${Date.now()}-${extMatch ? safeBase : `${safeBase}.png`}`;

  const seedMediaDir = join(siteDir, 'seed', 'media');
  const pubMediaDir = join(siteDir, 'public', 'media');
  mkdirSync(seedMediaDir, { recursive: true });
  mkdirSync(pubMediaDir, { recursive: true });

  writeFileSync(join(seedMediaDir, finalName), buf);
  writeFileSync(join(pubMediaDir, finalName), buf);

  return {
    ok: true,
    name: finalName,
    publicUrl: `/media/${finalName}`,
    seedPath: `seed/media/${finalName}`,
  };
}

/**
 * 统一执行所见即所得原地直改写回，并在修改后创建 Git Checkpoint 以便随时撤销。
 */
export function applySiteInlineEdit(siteDir, siteKey, payload = {}) {
  const mode = String(payload.mode || 'text').trim();
  const locale = String(payload.locale || 'en-US').trim();
  const sourceFile = String(payload.sourceFile || '').trim();
  const sourceLoc = String(payload.sourceLoc || '').trim();

  if (mode === 'text') {
    const oldText = String(payload.oldText || '').trim();
    const newText = String(payload.newText || '').trim();
    if (!oldText || !newText || oldText === newText) {
      return { ok: true, changed: false, msg: '文本未发生变化' };
    }
    const touched =
      replaceInSeedFiles(siteDir, locale, oldText, newText) ||
      updateNavigationInConfig(siteDir, locale, { oldText, newText }) ||
      replaceInSourceFile(siteDir, sourceFile, sourceLoc, oldText, newText);
    if (!touched) {
      throw new Error('未能定位该文本的存储位置（可能是动态拼接内容），可点击「AI 润色」交由 Agent 精准修改');
    }
    const checkpoint = createSiteCheckpoint(siteDir, `inline-edit(text): ${touched}`);
    return { ok: true, changed: true, targetFile: touched, checkpoint };
  }

  if (mode === 'link') {
    const oldText = String(payload.oldText || '').trim();
    const newText = String(payload.newText || '').trim();
    const oldHref = String(payload.oldHref || '').trim();
    const newHref = String(payload.newHref || '').trim();
    const touchedFiles = [];

    const navTouched = updateNavigationInConfig(siteDir, locale, { oldText, newText, oldHref, newHref });
    if (navTouched) touchedFiles.push(navTouched);

    if (oldText && newText && oldText !== newText && !navTouched) {
      const t =
        replaceInSeedFiles(siteDir, locale, oldText, newText) ||
        replaceInSourceFile(siteDir, sourceFile, sourceLoc, oldText, newText);
      if (t) touchedFiles.push(t);
    }
    if (oldHref && newHref && oldHref !== newHref && !navTouched) {
      const h =
        replaceInSeedFiles(siteDir, locale, oldHref, newHref) ||
        replaceInSourceFile(siteDir, sourceFile, sourceLoc, oldHref, newHref);
      if (h && !touchedFiles.includes(h)) touchedFiles.push(h);
    }

    if (touchedFiles.length === 0) {
      throw new Error('未能定位该链接或按钮的文案/地址存储位置，请尝试交由 AI 修改');
    }
    const checkpoint = createSiteCheckpoint(siteDir, `inline-edit(link): ${touchedFiles.join(',')}`);
    return { ok: true, changed: true, targetFile: touchedFiles.join(', '), checkpoint };
  }

  if (mode === 'image') {
    const oldSrc = String(payload.oldSrc || '').trim();
    const newSrc = String(payload.newSrc || '').trim();
    if (!newSrc) throw new Error('新图片地址不能为空');
    const touched =
      (oldSrc ? replaceInSeedFiles(siteDir, locale, oldSrc, newSrc, { isImage: true }) : null) ||
      (oldSrc ? replaceInSourceFile(siteDir, sourceFile, sourceLoc, oldSrc, newSrc) : null);
    if (!touched) {
      throw new Error('未能定位该图片的源码或 Seed 字段路径');
    }
    const checkpoint = createSiteCheckpoint(siteDir, `inline-edit(image): ${touched}`);
    return { ok: true, changed: true, targetFile: touched, checkpoint };
  }

  if (mode === 'section-move' || mode === 'section-delete') {
    const action = mode === 'section-delete' ? 'delete' : String(payload.direction || 'up');
    const res = mutateSectionOrder(
      siteDir,
      sourceFile,
      sourceLoc,
      action,
      typeof payload.sectionIndex === 'number' ? payload.sectionIndex : -1,
    );
    if (res.changed) {
      res.checkpoint = createSiteCheckpoint(siteDir, `inline-edit(section-${action}): ${res.targetFile}`);
    }
    return res;
  }

  throw new Error(`未知的原地编辑模式: ${mode}`);
}
