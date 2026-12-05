/**
 * 默认 robots / AI 爬虫策略（模板底座）。
 *
 * 原则（B2B 获客站）：
 * - 允许常规搜索与 AI「搜索/引用」类爬虫，利于 GEO 可见性
 * - 拒绝纯「模型训练」类爬虫（与 Cloudflare AI Crawl Control Training=Disallow 语义一致）
 * - /api/ 一律禁止
 *
 * Deploy 侧可再开启 Bot Preference Sync 做边缘强制；本文件只表达站点偏好。
 */
import { getResolvedSiteConfig } from '@/core/cms/runtime-env';

/** AI 搜索 / 回答引用（建议 Allow） */
export const AI_SEARCH_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Applebot',
] as const;

/** 训练 / 扩展语料（默认 Disallow） */
export const AI_TRAINING_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'Bytespider',
  'meta-externalagent',
  'Amazonbot',
  'Diffbot',
  'omgili',
  'FacebookBot',
] as const;

export function buildRobotsTxt(origin: string): string {
  const cfg = getResolvedSiteConfig();
  const ai = cfg.aiCrawlers || {};
  const allowSearch = ai.allowSearch !== false;
  const disallowTraining = ai.disallowTraining !== false;

  const lines: string[] = [
    '# cizhenyu-site-starter robots — platform defaults',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
  ];

  if (allowSearch) {
    lines.push('# AI search / answer citation');
    for (const bot of AI_SEARCH_BOTS) {
      lines.push(`User-agent: ${bot}`, 'Allow: /', 'Disallow: /api/', '');
    }
  }

  if (disallowTraining) {
    lines.push('# AI training / foundation-model corpus');
    for (const bot of AI_TRAINING_BOTS) {
      lines.push(`User-agent: ${bot}`, 'Disallow: /', '');
    }
  }

  lines.push(`Sitemap: ${origin.replace(/\/$/, '')}/sitemap.xml`, '');
  return lines.join('\n');
}
