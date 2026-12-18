/**
 * 预览内在线写回已下线：改动一律走「点选 → Agent」。
 * 保留导出以免旧调用方崩溃；调用即明确失败。
 */

const OFFLINE_MSG =
  '预览内在线修改已下线：请点选元素后选择「改文案 / 调布局 / 调样式 / 其它」，由 Agent 改源码与数据。';

export function saveInlineUploadedImage() {
  const err = new Error(OFFLINE_MSG);
  err.code = 'INLINE_EDIT_OFFLINE';
  throw err;
}

export function applySiteInlineEdit() {
  const err = new Error(OFFLINE_MSG);
  err.code = 'INLINE_EDIT_OFFLINE';
  throw err;
}
