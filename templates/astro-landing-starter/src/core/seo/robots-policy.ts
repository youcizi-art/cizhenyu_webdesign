/**
 * 默认 robots / AI 爬虫策略（模板底座）。
 *
 * 原则（B2B 获客站 / GEO）：
 * - 允许常规搜索与 AI「搜索/引用」类爬虫（含国内检索：百度/字节/搜狗/神马）
 * - 拒绝纯「模型训练」类爬虫（与 Cloudflare AI Crawl Control Training=Disallow 语义一致）
 * - Bytespider 同时承担字节系检索（豆包），归检索侧 Allow，禁止再放入训练黑名单
 * - /api/ 一律禁止
 *
 * Deploy 侧可再开启 Bot Preference Sync 做边缘强制；本文件只表达站点偏好。
 */
import { getResolvedSiteConfig } from '@/core/cms/runtime-env';

/** 搜索引擎 + AI 搜索 / 回答引用（建议 Allow） */
export const AI_SEARCH_BOTS = [
  'Googlebot',
  'Bingbot',
  'Baiduspider',
  'Baiduspider-mobile',
  'Bytespider',
  'Sogou web spider',
  'Sogou',
  'YisouSpider',
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Applebot',
] as const;

/** 训练 / 扩展语料（默认 Disallow；勿把检索爬虫放进本列表） */
export const AI_TRAINING_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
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
    lines.push('# Search engines + AI search / answer citation');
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

  const base = origin.replace(/\/$/, '');
  lines.push(
    `Sitemap: ${base}/sitemap.xml`,
    `# AI index: ${base}/llms.txt`,
    `# AI full index: ${base}/llms-full.txt`,
    ''
  );
  return lines.join('\n');
}
