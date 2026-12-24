/**
 * 内容读写模式：local（mock/seed）vs live（cms 直连）。
 * 写目标跟随当前模式；双写仅当用户显式要求；完整对齐靠更新部署。
 *
 * 与 Deploy publishMode（static|cms）正交：Studio 的 local/live 管「现在改哪边」；
 * publishMode 管「这次怎么发」。页面读数始终经 cmsFetchData（mock→seed transport / cms→Binding|HTTP）。
 * seed/** 是可 inject 快照，不是线上可访问库；禁止为 static 另造第二套读法。
 */
import { getBridgeContextSafe } from './bridge-client.mjs';

/** @typedef {'local' | 'live'} ContentMode */

/**
 * @param {string} raw
 * @returns {ContentMode}
 */
export function normalizeContentMode(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase();
  if (s === 'live' || s === 'cms' || s === 'online') return 'live';
  return 'local';
}

/**
 * @param {string} dataSource mock | cms
 * @returns {ContentMode}
 */
export function contentModeFromDataSource(dataSource) {
  return String(dataSource || '').trim() === 'cms' ? 'live' : 'local';
}

/**
 * @param {ContentMode} mode
 * @returns {'mock' | 'cms'}
 */
export function dataSourceFromContentMode(mode) {
  return normalizeContentMode(mode) === 'live' ? 'cms' : 'mock';
}

/**
 * 预览子进程环境：local 强制 mock；live 注入 CMS origin。
 * @param {{ dataSource?: string }} detail
 * @returns {Promise<{ env: Record<string, string>, mode: ContentMode, cmsOrigin: string, warnings: string[] }>}
 */
export async function resolvePreviewDataEnv(detail) {
  const mode = contentModeFromDataSource(detail?.dataSource);
  const warnings = [];
  /** @type {Record<string, string>} */
  const env = {};

  if (mode === 'local') {
    env.PUBLIC_DATA_SOURCE = 'mock';
    return { env, mode, cmsOrigin: '', warnings };
  }

  const ctx = await getBridgeContextSafe();
  const cmsOrigin = String(ctx?.cms?.origin || '')
    .trim()
    .replace(/\/$/, '');
  const loggedIn = Boolean(ctx?.cms?.loggedIn);

  env.PUBLIC_DATA_SOURCE = 'cms';
  if (cmsOrigin && loggedIn) {
    env.PUBLIC_CMS_API_BASE = cmsOrigin;
  } else {
    warnings.push(
      '直连模式需要已登录的 CMS：请先在 Deploy / 工作台顶栏登录 CMS，否则预览无法拉数。',
    );
  }
  return { env, mode, cmsOrigin: loggedIn ? cmsOrigin : '', warnings };
}

/**
 * 注入到每轮 Agent 提示词：写目标跟随模式。
 * @param {ContentMode | string} modeOrDataSource
 */
export function buildContentModePromptBlock(modeOrDataSource) {
  const raw = String(modeOrDataSource || '').trim().toLowerCase();
  const mode =
    raw === 'cms' || raw === 'live' || raw === 'online'
      ? 'live'
      : raw === 'mock' || raw === 'local'
        ? 'local'
        : contentModeFromDataSource(modeOrDataSource);

  if (mode === 'live') {
    return `
[Content mode: live / cms]
- Current Studio mode is **live**: content reads/writes target the online CMS (cmsmcp \`cms_entity_save\` / drafts), not seed files — unless the user explicitly asks to edit seed or dual-write.
- Do **not** dual-write local seed + CMS by default. Dual-write only when the user clearly asks for both sides.
- If a record exists only in CMS, update CMS only. If it exists only in local seed, update seed only (and say so).
- Full local↔online alignment (seed + media → CMS → edge) is done via **update deploy** (\`deploy_publish_site\` publishMode=cms, deployMode=update), not by silent sync on every edit.
- Reply briefly which side you changed (live CMS / local seed / both).`;
  }

  return `
[Content mode: local / mock]
- Current Studio mode is **local**: content reads/writes target \`seed/*.json\` (+ \`seed/media/\`). Do **not** call cmsmcp entity writes or change live CMS data unless the user explicitly asks for live/online edits or dual-write.
- Do **not** dual-write by default. Dual-write only when the user clearly asks for both sides.
- If a record exists only locally, update seed only. If the user points at online-only data while in local mode, ask to switch to live or pull via update deploy — do not invent a second truth.
- To push local drafts online, use **update deploy** (\`deploy_publish_site\` publishMode=cms, deployMode=update). Static-only sites use publishMode=static (same loader; bake seed at build — showcase → pages, **forum/qa stay workers**); upgrade later with publishMode=cms on the same siteKey — never invent a second read path.
- Reply briefly which side you changed (local seed / live CMS / both).`;
}
