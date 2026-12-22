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
  if (dataSource) lines.push(`- Data source: \`${dataSource}\` (mock=seed files; cms=Payload CMS)`);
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
 * 点选元素后的 Agent 指令模板（全部改动走 Agent，无预览内写回）。
 */
export function buildPickIntentPrompt(
  intent: PickIntent,
  info: PickedElementInfo,
  dataSource?: string | null,
): string {
  const ctx = contextBlock(info, dataSource);
  const isCms = dataSource === 'cms';
  const hasMedia = Boolean(info.mediaSrc || info.bgImage);

  if (intent === 'copy') {
    return [
      'Please revise the copy for the picked element.',
      'Rules:',
      '- Keep brand voice; do not invent trademarks or fake certifications.',
      isCms
        ? '- Site is in live/cms mode: update the matching Payload/CMS field via cmsmcp; do not dual-write seed unless the user explicitly asks. Do not hardcode a string that CMS will overwrite.'
        : '- Site is in local/mock mode: update the matching seed JSON field for ALL configured locales when this is content (not chrome). Do not write live CMS unless the user explicitly asks.',
      '- If the text is UI chrome hardcoded in Astro (isZh ternary), refactor to seed/CMS field when practical; otherwise edit the source carefully for each locale branch.',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired change: ',
    ].join('\n');
  }

  if (intent === 'layout') {
    return [
      'Please adjust the layout around the picked element (spacing, hierarchy, grid/flex, section rhythm).',
      'Rules:',
      '- Prefer editing Astro skin/components; do not invent new CMS fields unless required.',
      '- Keep mobile responsiveness and existing design-system constraints.',
      '- Do not change multilingual content unless layout forces a structural copy move.',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired layout change: ',
    ].join('\n');
  }

  if (intent === 'style') {
    return [
      'Please fine-tune visual style around the picked element (typography, color within brand tokens, emphasis, decorative media).',
      'Rules:',
      '- Use existing theme/CSS variables/Tailwind patterns; avoid one-off purple/neon clichés.',
      '- Do not add user-facing style controls; implement in source.',
      hasMedia
        ? '- This node may use img/src or CSS background-image; update the correct asset reference (static public / seed / CMS field) rather than a one-off hardcoded URL.'
        : '- Do not rewrite content unless a style change requires a class-bound structure tweak.',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired style change: ',
    ].join('\n');
  }

  return [
    'Please help with the picked element (describe the change below).',
    'You may change copy, layout, style, or media (including CSS background-image / img / video) as needed.',
    '',
    'Picked element:',
    ctx,
    '',
    'Request: ',
  ].join('\n');
}
