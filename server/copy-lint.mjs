/**
 * Lightweight model-copy tells detector (Taste-inspired, self-implemented).
 * Scans seed JSON + homepage Astro for empty marketing cadence, fake locale facts,
 * and AI filler phrases. Used by design-audit as Reflex (worst patterns → Floor).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILLER_RE =
  /\b(?:unlock|unleash|elevate|empower|seamless|cutting[- ]edge|next[- ]level|game[- ]changer|revolutionary|synergy|leverage|holistic|robust|scalable solution|in today's (?:fast[- ]paced|digital) world|welcome to the future)\b/gi;

const FAKE_CONTACT_RE =
  /\b(?:example\.com|test@test\.com|xxx[- ]?\d{3,}|555[- ]?0(?:1|1)0\d|123[- ]?456[- ]?7890|your[- ]?(?:email|company|brand)|lorem ipsum|待补充|占位|假数据)\b/gi;

const EMPTY_CTA_RE =
  /\b(?:learn more|click here|get started today|contact us now|explore more|discover more)\b/gi;

function walkFiles(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name.startsWith('.')) continue;
    const full = join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(full);
  }
  return out;
}

function collectHits(raw, rel, re, bucket, max = 8) {
  if (bucket.length >= max) return;
  re.lastIndex = 0;
  const m = raw.match(re);
  if (!m?.length) return;
  const sample = [...new Set(m.map((x) => String(x).trim().toLowerCase()))].slice(0, 3);
  bucket.push({ file: rel, samples: sample, count: m.length });
}

/**
 * @param {string} siteDir
 * @returns {{
 *   fillerHits: Array<{file:string,samples:string[],count:number}>,
 *   fakeContactHits: Array<{file:string,samples:string[],count:number}>,
 *   emptyCtaHits: Array<{file:string,samples:string[],count:number}>,
 *   fillerCount: number,
 *   fakeContactCount: number,
 *   emptyCtaCount: number,
 * }}
 */
export function lintSiteCopy(siteDir) {
  const fillerHits = [];
  const fakeContactHits = [];
  const emptyCtaHits = [];

  const seedFiles = walkFiles(join(siteDir, 'seed'), ['.json']).filter(
    (f) => !f.endsWith('seed.manifest.json'),
  );
  const homeCandidates = [
    join(siteDir, 'src', 'pages', '[locale]', 'index.astro'),
    join(siteDir, 'src', 'pages', 'index.astro'),
  ];
  const files = [
    ...seedFiles,
    ...homeCandidates.filter((p) => existsSync(p)),
  ];

  for (const file of files) {
    let raw = '';
    try {
      raw = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const rel = file.slice(siteDir.length + 1).replace(/\\/g, '/');
    collectHits(raw, rel, FILLER_RE, fillerHits);
    collectHits(raw, rel, FAKE_CONTACT_RE, fakeContactHits);
    collectHits(raw, rel, EMPTY_CTA_RE, emptyCtaHits);
  }

  const sum = (hits) => hits.reduce((n, h) => n + h.count, 0);
  return {
    fillerHits,
    fakeContactHits,
    emptyCtaHits,
    fillerCount: sum(fillerHits),
    fakeContactCount: sum(fakeContactHits),
    emptyCtaCount: sum(emptyCtaHits),
  };
}

/**
 * Push-ready check objects for design-audit.
 * Fake contacts → floor; filler / empty CTA → reflex.
 */
export function copyLintChecks(siteDir) {
  const lint = lintSiteCopy(siteDir);
  const fmt = (hits) =>
    hits
      .slice(0, 4)
      .map((h) => `${h.file}(${h.samples.join('/')})`)
      .join('；');

  return [
    {
      id: 'copy-no-fake-contacts',
      ok: lint.fakeContactCount === 0,
      title: '文案诚实：无占位联系方式 / Lorem / 假数据标记',
      detail:
        lint.fakeContactCount === 0
          ? 'seed 与首页未检出 example.com / Lorem / 待补充等假数据标记'
          : `疑似假数据/占位：${fmt(lint.fakeContactHits)}`,
      tier: 'floor',
    },
    {
      id: 'copy-no-ai-filler',
      ok: lint.fillerCount <= 2,
      title: '文案克制：少用 unlock/seamless/elevate 等 AI 填充词',
      detail:
        lint.fillerCount <= 2
          ? `AI 填充词命中 ${lint.fillerCount}（阈值可接受）`
          : `AI 填充词偏多（${lint.fillerCount}）：${fmt(lint.fillerHits)} — 改写为具体事实与品类承诺`,
      tier: 'reflex',
    },
    {
      id: 'copy-cta-specificity',
      ok: lint.emptyCtaCount <= 4,
      title: 'CTA 具体：少用 Learn more / Click here 空壳',
      detail:
        lint.emptyCtaCount <= 4
          ? `空壳 CTA 命中 ${lint.emptyCtaCount}`
          : `空壳 CTA 偏多（${lint.emptyCtaCount}）：${fmt(lint.emptyCtaHits)} — 用动作+对象（如 Get a quote / Start free）`,
      tier: 'reflex',
    },
  ];
}
