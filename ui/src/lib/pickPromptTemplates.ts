import type { PickedElementInfo } from '../types/studio';

export type PickIntent = 'copy' | 'layout' | 'style' | 'custom';

function locLine(info: PickedElementInfo): string {
  if (info.sourceFile) {
    return `${info.sourceFile}${info.sourceLoc ? `:${info.sourceLoc}` : ''}`;
  }
  return `page ${info.pathname || '/'}`;
}

function contextBlock(info: PickedElementInfo, dataSource?: string | null): string {
  const lines = [
    `- Location: \`${locLine(info)}\``,
    `- Tag: \`<${info.tag || 'element'}>\``,
    `- Page: \`${info.pathname || '/'}\``,
  ];
  if (info.locale) lines.push(`- UI locale: \`${info.locale}\``);
  if (dataSource) lines.push(`- Data source: \`${dataSource}\``);
  const text = (info.text || '').trim();
  if (text) lines.push(`- Visible text: "${text.slice(0, 160)}"`);
  if (info.className) lines.push(`- class: \`${info.className.slice(0, 160)}\``);
  if (info.mediaSrc) lines.push(`- Media/src: \`${info.mediaSrc.slice(0, 220)}\``);
  if (info.bgImage) lines.push(`- CSS background-image: \`${info.bgImage.slice(0, 220)}\``);
  if (info.mediaType) lines.push(`- Media hint: \`${info.mediaType}\``);
  if (info.mediaField) lines.push(`- Media field: \`${info.mediaField}\``);
  return lines.join('\n');
}

/**
 * 点选元素后的短指令模板（与原生 UI 同文透传；长规则留给站点 AGENTS.md）。
 */
export function buildPickIntentPrompt(
  intent: PickIntent,
  info: PickedElementInfo,
  dataSource?: string | null,
): string {
  const ctx = contextBlock(info, dataSource);
  const isCms = dataSource === 'cms';

  if (intent === 'copy') {
    return [
      isCms ? '请改写所选元素文案（写 CMS 对应字段）。' : '请改写所选元素文案（写 seed 对应字段，各 locale）。',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired change: ',
    ].join('\n');
  }

  if (intent === 'layout') {
    return [
      '请调整所选元素附近的布局（间距、层级、栅格/弹性）。',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired layout change: ',
    ].join('\n');
  }

  if (intent === 'style') {
    return [
      '请微调所选元素附近的视觉样式（字体、品牌色、强调、媒体）。',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired style change: ',
    ].join('\n');
  }

  return [
    '请处理所选元素（在下方说明改动）。',
    '',
    'Picked element:',
    ctx,
    '',
    'Request: ',
  ].join('\n');
}
