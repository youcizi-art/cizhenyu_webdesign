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
  if (info.className) lines.push(`- class: \`${info.className.slice(0, 120)}\``);
  return lines.join('\n');
}

/**
 * 点选元素后的 Agent 指令模板（文案走 Agent；布局/样式只改皮肤）。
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
      'Please revise the copy for the picked element.',
      'Rules:',
      '- Keep brand voice; do not invent trademarks or fake certifications.',
      isCms
        ? '- Site dataSource is cms: update the matching Payload/CMS field (or seed inject source of truth), not a one-off hardcoded string that will be overwritten.'
        : '- Site dataSource is mock: update the matching seed JSON field for ALL configured locales when this is content (not chrome).',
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
      'Please fine-tune visual style around the picked element (typography, color within brand tokens, emphasis).',
      'Rules:',
      '- Use existing theme/CSS variables/Tailwind patterns; avoid one-off purple/neon clichés.',
      '- Do not add user-facing style controls; implement in source.',
      '- Do not rewrite content unless a style change requires a class-bound structure tweak.',
      '',
      'Picked element:',
      ctx,
      '',
      'Desired style change: ',
    ].join('\n');
  }

  return [
    'Please help with the picked element (describe the change below).',
    '',
    'Picked element:',
    ctx,
    '',
    'Request: ',
  ].join('\n');
}

/**
 * 媒体辅助：按来源生成「让 AI 改该字段」指令（cms 禁止本地假保存）。
 */
export function buildMediaFieldPrompt(
  info: PickedElementInfo,
  dataSource?: string | null,
): string {
  const field = (info.mediaField || '').trim();
  const kind = (info.mediaKind || 'unknown').trim() || 'unknown';
  const mediaType = (info.mediaType || 'image').trim() || 'image';
  const src = (info.mediaSrc || info.text || '').trim();
  const isCms = dataSource === 'cms' || kind === 'cms';

  const lines = [
    `Please update the ${mediaType} for the picked media element.`,
    'Rules:',
    kind === 'static'
      ? '- This is a site-static asset (skin / brand.logo). Replace the local file and update the reference in site.config / Astro source.'
      : kind === 'seed'
        ? '- This is a seed/brand media field. Update the matching seed JSON field for all locales when applicable; note it may be overwritten after CMS inject.'
        : isCms
          ? '- This media is CMS-owned. Do NOT hardcode a local-only src that will be overwritten. Update the Payload/CMS field (or cmsmcp), or the seed inject source of truth if still mock.'
          : '- Provenance is unclear (untagged). Infer the correct source of truth (seed vs CMS vs static public asset) before changing; do not invent a one-off hardcoded URL.',
    '',
    'Picked media:',
    `- Kind: \`${kind}\``,
    `- Media type: \`${mediaType}\``,
    field ? `- Field: \`${field}\`` : '- Field: (unknown — locate from nearby seed/CMS schema)',
    src ? `- Current src: \`${src.slice(0, 200)}\`` : null,
    `- Page: \`${info.pathname || '/'}\``,
    info.sourceFile
      ? `- Location: \`${info.sourceFile}${info.sourceLoc ? `:${info.sourceLoc}` : ''}\``
      : null,
    dataSource ? `- Data source: \`${dataSource}\`` : null,
    info.locale ? `- UI locale: \`${info.locale}\`` : null,
    '',
    'Desired change: ',
  ].filter(Boolean) as string[];

  return lines.join('\n');
}
