/**
 * 本地文档 → Markdown（@firecrawl/anydoc）。
 * 首版不做托管 OCR；扫描 PDF 返回可读错误。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MATERIAL_MAX_BYTES = 15 * 1024 * 1024;
export const MATERIAL_MAX_COUNT = 5;
export const MATERIAL_PROMPT_CHARS = 8000;

const ALLOWED_EXTS = new Set([
  '.doc',
  '.docx',
  '.docm',
  '.ppt',
  '.pps',
  '.pot',
  '.pptx',
  '.pptm',
  '.ppsx',
  '.ppsm',
  '.xls',
  '.xlsx',
  '.xlsm',
  '.xlsb',
  '.odt',
  '.ods',
  '.odp',
  '.rtf',
  '.epub',
  '.csv',
  '.pdf',
  '.txt',
  '.md',
  '.markdown',
]);

/** @type {null | typeof import('@firecrawl/anydoc')} */
let anydocMod = null;

async function loadAnydoc() {
  if (anydocMod) return anydocMod;
  try {
    anydocMod = await import('@firecrawl/anydoc');
    return anydocMod;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`无法加载本地文档转换库 @firecrawl/anydoc：${msg}`);
  }
}

export function isAllowedMaterialExt(fileName = '') {
  const ext = extname(String(fileName || '')).toLowerCase();
  return ALLOWED_EXTS.has(ext);
}

function mapConvertError(error) {
  const code = String(error?.code || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (code === 'needscr' || code === 'needocr') {
    return '该 PDF 为扫描件/纯图片页，本地无法识别文字。请上传可选中文字的 PDF，或先用 OCR 工具转成文本后再传。';
  }
  if (code === 'encrypted') {
    return '文件已加密或受密码保护，请解除保护后再上传。';
  }
  if (code === 'unsupported') {
    return '不支持的文件格式。请上传 Word / Excel / PPT / PDF / CSV / ODT / RTF / EPUB / Markdown。';
  }
  if (code === 'malformed') {
    return '文件结构损坏，无法提取有效内容。';
  }
  if (code === 'resourcelimit') {
    return '文件过大或结构过深，已触达安全上限。请拆分后再传。';
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  if (/ocr|scanned|image-only/i.test(msg)) {
    return '该 PDF 为扫描件/纯图片页，本地无法识别文字。请上传可选中文字的 PDF。';
  }
  return msg || '文档转换失败';
}

/**
 * @param {string | Buffer} source 绝对路径或 Buffer
 * @param {string} [hintExt] 如 '.docx' / 'docx'
 * @returns {Promise<{ markdown: string, chars: number }>}
 */
export async function parseDocumentToMarkdown(source, hintExt = '') {
  const extRaw = String(hintExt || (typeof source === 'string' ? extname(source) : ''))
    .trim()
    .toLowerCase();
  const ext = extRaw.startsWith('.') ? extRaw : extRaw ? `.${extRaw}` : '';

  // 纯文本直接读，避免进 anydoc
  if (ext === '.txt' || ext === '.md' || ext === '.markdown') {
    const text =
      typeof source === 'string'
        ? readFileSync(source, 'utf8')
        : Buffer.isBuffer(source)
          ? source.toString('utf8')
          : '';
    const markdown = String(text || '').trim();
    if (!markdown) throw new Error('文档内容为空');
    return { markdown, chars: markdown.length };
  }

  const mod = await loadAnydoc();
  const toMarkdown = mod.toMarkdown;
  const toMarkdownBytes = mod.toMarkdownBytes;

  try {
    let markdown = '';
    if (typeof source === 'string') {
      markdown = await toMarkdown(source);
    } else if (Buffer.isBuffer(source)) {
      const formatHint = ext.replace(/^\./, '') || undefined;
      markdown = formatHint
        ? await toMarkdownBytes(source, formatHint)
        : await toMarkdownBytes(source);
    } else {
      throw new Error('无效的文档输入');
    }
    markdown = String(markdown || '').trim();
    if (!markdown) throw new Error('转换结果为空');
    return { markdown, chars: markdown.length };
  } catch (err) {
    throw new Error(mapConvertError(err));
  }
}

/**
 * 将多份材料 Markdown 汇总为站点 `.webdesign/content-brief.md`
 * @param {string} siteDir
 * @param {Array<{ id?: string, name?: string, mdRelPath?: string, chars?: number, status?: string }>} materialDocs
 * @param {string} [pasteMaterials] 粘贴的 realBusinessMaterials
 */
export function rebuildContentBrief(siteDir, materialDocs = [], pasteMaterials = '') {
  const wd = join(siteDir, '.webdesign');
  mkdirSync(wd, { recursive: true });
  const briefPath = join(wd, 'content-brief.md');
  const docs = Array.isArray(materialDocs) ? materialDocs : [];
  const parts = [
    '# Content brief (user materials)',
    '',
    '> Source of truth for seed copy. Do not invent facts that contradict this brief.',
    `> Generated: ${new Date().toISOString()}`,
    '',
  ];

  const paste = String(pasteMaterials || '').trim();
  if (paste) {
    parts.push('## Pasted notes', '', paste, '');
  }

  for (const doc of docs) {
    if (!doc || doc.status === 'error') continue;
    const mdRel = String(doc.mdRelPath || '').replace(/\\/g, '/');
    if (!mdRel) continue;
    const abs = join(siteDir, mdRel);
    if (!existsSync(abs)) continue;
    const body = readFileSync(abs, 'utf8').trim();
    if (!body) continue;
    parts.push(`## File: ${doc.name || basename(mdRel)}`, '');
    parts.push(`<!-- id=${doc.id || ''} chars=${doc.chars || body.length} path=${mdRel} -->`, '');
    parts.push(body, '');
  }

  const markdown = `${parts.join('\n').trim()}\n`;
  writeFileSync(briefPath, markdown, 'utf8');
  return {
    absPath: briefPath,
    relPath: '.webdesign/content-brief.md',
    chars: markdown.length,
    hasContent: Boolean(paste) || docs.some((d) => d && d.status !== 'error' && d.mdRelPath),
  };
}

/**
 * 截断注入 Prompt 的材料正文，并附上全文路径提示。
 */
export function buildMaterialsPromptBlock({
  contentSourceMode = 'agent',
  pasteMaterials = '',
  briefRelPath = '.webdesign/content-brief.md',
  briefExcerpt = '',
  materialDocs = [],
} = {}) {
  const mode = contentSourceMode === 'materials' ? 'materials' : 'agent';
  const okDocs = (Array.isArray(materialDocs) ? materialDocs : []).filter(
    (d) => d && d.status !== 'error' && (d.mdRelPath || d.chars),
  );
  const paste = String(pasteMaterials || '').trim();
  const excerpt = String(briefExcerpt || '').trim();
  if (mode !== 'materials' && !paste && !okDocs.length && !excerpt) {
    return '';
  }

  const lines = [
    '',
    '## 5. User business materials (source of truth; never fabricate conflicting facts)',
    `- **contentSourceMode**: \`${mode}\`${mode === 'materials' ? ' — prefer these materials when writing seed/*.json; fill gaps only when missing and mark inferred copy.' : ' — agent may author freely; still respect any facts below if present.'}`,
  ];
  if (okDocs.length || excerpt || paste) {
    lines.push(`- **Full brief on disk**: \`${briefRelPath}\` (read this file for complete text if truncated below).`);
  }
  if (okDocs.length) {
    lines.push('- **Uploaded docs**:');
    for (const d of okDocs.slice(0, MATERIAL_MAX_COUNT)) {
      lines.push(
        `  - ${d.name || d.id} (\`${d.mdRelPath || ''}\`, ${d.chars || 0} chars)`,
      );
    }
  }
  const body = excerpt || paste;
  if (body) {
    const sliced = body.slice(0, MATERIAL_PROMPT_CHARS);
    lines.push('', '### Excerpt', '', sliced);
    if (body.length > MATERIAL_PROMPT_CHARS) {
      lines.push('', `… truncated (${body.length} chars total); continue from \`${briefRelPath}\`.`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

/** 供调试：把 file URL 打出来，避免打包器误删 */
export function anydocPackageHint() {
  try {
    return pathToFileURL(join(process.cwd(), 'node_modules', '@firecrawl', 'anydoc')).href;
  } catch {
    return '@firecrawl/anydoc';
  }
}
