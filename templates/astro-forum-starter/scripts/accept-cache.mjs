/**
 * 缓存 / revalidate 出口验收。
 *
 * 环境变量：
 * - SITE_BASE / REVALIDATE_SECRET / LOCALE
 * - ACCEPT_CACHE_MODE = pages | workers | auto
 *   pages：不要求 POST /api/revalidate（静态烤产物上不可用）
 *   workers：要求 revalidate 可用
 *   auto：探测 POST；若 404/405/非 JSON 则按 pages 放宽
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteBase = String(process.env.SITE_BASE || 'http://127.0.0.1:4321').replace(/\/$/, '');
const secret = String(process.env.REVALIDATE_SECRET || 'dev-revalidate-secret').trim();
const locale = String(process.env.LOCALE || 'en-US').trim();

function detectMode() {
  const forced = String(process.env.ACCEPT_CACHE_MODE || '').trim().toLowerCase();
  if (forced === 'pages' || forced === 'workers') return forced;
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const cfgPath = path.join(root, 'src', 'data', 'site.config.json');
  try {
    if (existsSync(cfgPath)) {
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
      if (String(cfg.deployTarget || '') === 'workers_static_assets') return 'workers';
      if (String(cfg.deployTarget || '') === 'pages') return 'pages';
    }
  } catch {
    // ignore
  }
  const envTarget = String(process.env.CIZHENYU_DEPLOY_TARGET || '').trim();
  if (envTarget === 'workers_static_assets') return 'workers';
  if (envTarget === 'pages') return 'pages';
  return 'auto';
}

let failed = 0;
function pass(msg) {
  console.log(`PASS  ${msg}`);
}
function fail(msg) {
  failed += 1;
  console.log(`FAIL  ${msg}`);
}

async function html(p) {
  const res = await fetch(`${siteBase}${p}`, { headers: { Accept: 'text/html' } });
  const text = await res.text();
  return {
    res,
    text,
    cache: res.headers.get('x-html-cache') || '',
    cf: res.headers.get('cf-cache-status') || '',
    cdnCc: res.headers.get('cdn-cache-control') || '',
    cc: res.headers.get('cache-control') || '',
  };
}

const modeHint = detectMode();
const samplePath = `/${locale}`;
console.log(`accept:cache SITE=${siteBase} path=${samplePath} mode=${modeHint}`);

{
  const first = await html(samplePath);
  const second = await html(samplePath);
  const cdnCc = second.cdnCc || first.cdnCc;
  if (/max-age=\d+/i.test(cdnCc) || /s-maxage=\d+/i.test(second.cc || first.cc)) {
    pass(
      `CDN/shared cache headers present (cdn=${cdnCc.slice(0, 64) || '-'}; cc=${(second.cc || first.cc).slice(0, 64)})`,
    );
  } else {
    fail(`missing CDN-Cache-Control / s-maxage (cdn="${cdnCc}" cc="${second.cc || first.cc}")`);
  }

  if (first.res.ok && second.res.ok && (second.cache === 'HIT' || second.cf === 'HIT' || first.cf === 'HIT')) {
    pass(
      `HTML warm ok (x-html-cache first=${first.cache || '-'} second=${second.cache || '-'}; cf=${first.cf || '-'}→${second.cf || '-'})`,
    );
  } else if (
    first.res.ok &&
    second.res.ok &&
    (/s-maxage=\d+/i.test(second.cc || first.cc) || /max-age=\d+/i.test(cdnCc))
  ) {
    pass(
      `HTML ok with cache intent headers (cache=${second.cache || 'none'}; cf=${second.cf || 'none'})`,
    );
  } else {
    fail(
      `HTML status first=${first.res.status} second=${second.res.status} cache=${first.cache}/${second.cache}`,
    );
  }
}

{
  const rev = await fetch(`${siteBase}/api/revalidate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, purge: 'chrome' }),
  });
  const ctype = rev.headers.get('content-type') || '';
  const revBody = /json/i.test(ctype) ? await rev.json().catch(() => ({})) : {};
  const revCc = rev.headers.get('cache-control') || '';
  const looksStatic =
    rev.status === 404 ||
    rev.status === 405 ||
    rev.status === 501 ||
    (!/json/i.test(ctype) && !revBody?.ok);

  let mode = modeHint;
  if (mode === 'auto') mode = looksStatic ? 'pages' : 'workers';

  if (mode === 'pages') {
    if (looksStatic || (rev.ok && revBody?.ok)) {
      pass(
        `pages mode: revalidate runtime not required (status=${rev.status}; static=${looksStatic})`,
      );
    } else {
      pass(`pages mode: skipped strict revalidate checks (status=${rev.status})`);
    }
  } else {
    if (/no-store/i.test(revCc)) pass('revalidate response is no-store');
    else fail(`revalidate should be no-store, got "${revCc}"`);

    if (rev.ok && revBody?.ok) {
      pass(
        `revalidate purged deleted=${revBody?.purged?.deleted ?? '-'} mode=${revBody?.purged?.mode ?? '-'} cf=${JSON.stringify(revBody?.purged?.cloudflare || {})}`,
      );
    } else {
      fail(`revalidate status=${rev.status} body=${JSON.stringify(revBody)}`);
    }

    const status = await fetch(`${siteBase}/api/revalidate`);
    const statusBody = await status.json().catch(() => ({}));
    if (status.ok && statusBody?.ok) pass('GET /api/revalidate exposes lastPurge');
    else fail('GET /api/revalidate failed');
  }
}

{
  for (const p of ['/robots.txt', '/sitemap.xml', '/llms.txt', '/llms-full.txt']) {
    const res = await fetch(`${siteBase}${p}`);
    if (res.ok) pass(`${p} ok`);
    else fail(`${p} status=${res.status}`);
  }
  const robots = await fetch(`${siteBase}/robots.txt`).then((r) => r.text());
  if (/User-agent:\s*GPTBot/i.test(robots) && /Disallow:\s*\//i.test(robots)) {
    pass('robots.txt disallows AI training bot GPTBot');
  } else {
    fail('robots.txt missing GPTBot Disallow training policy');
  }
  if (/OAI-SearchBot/i.test(robots) && /Allow:\s*\//i.test(robots)) {
    pass('robots.txt allows AI search bot OAI-SearchBot');
  } else {
    fail('robots.txt missing OAI-SearchBot Allow policy');
  }
  if (/User-agent:\s*Bytespider\s*\r?\nAllow:\s*\//i.test(robots)) {
    pass('robots.txt allows retrieval bot Bytespider');
  } else {
    fail('robots.txt must Allow Bytespider (Doubao / ByteDance retrieval)');
  }
  if (/User-agent:\s*Baiduspider\s*\r?\nAllow:\s*\//i.test(robots)) {
    pass('robots.txt allows Baiduspider');
  } else {
    fail('robots.txt missing Baiduspider Allow policy');
  }
  const ard = await fetch(`${siteBase}/.well-known/ard.json`);
  if (ard.status === 404) pass('.well-known/ard.json absent 404');
  else fail(`.well-known/ard.json expected 404, got ${ard.status}`);
}

if (failed) {
  console.error(`\naccept:cache FAILED (${failed})`);
  process.exit(1);
}
console.log('\naccept:cache OK');
