/**
 * 缓存 / revalidate 出口验收（对齐 cizhenyu_astro accept:cd 核心项）。
 *
 * 本地：先 npm run build && npx wrangler pages dev dist 或生产 URL
 * 环境变量：SITE_BASE / REVALIDATE_SECRET / LOCALE
 */
const siteBase = String(process.env.SITE_BASE || 'http://127.0.0.1:4321').replace(/\/$/, '');
const secret = String(process.env.REVALIDATE_SECRET || 'dev-revalidate-secret').trim();
const locale = String(process.env.LOCALE || 'en-US').trim();

let failed = 0;
function pass(msg) {
  console.log(`PASS  ${msg}`);
}
function fail(msg) {
  failed += 1;
  console.log(`FAIL  ${msg}`);
}

async function html(path) {
  const res = await fetch(`${siteBase}${path}`, { headers: { Accept: 'text/html' } });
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

const samplePath = `/${locale}`;
console.log(`accept:cache SITE=${siteBase} path=${samplePath}`);

{
  const first = await html(samplePath);
  const second = await html(samplePath);
  const cdnCc = second.cdnCc || first.cdnCc;
  if (/max-age=\d+/i.test(cdnCc) || /s-maxage=\d+/i.test(second.cc || first.cc)) {
    pass(`CDN/shared cache headers present (cdn=${cdnCc.slice(0, 64) || '-'}; cc=${(second.cc || first.cc).slice(0, 64)})`);
  } else {
    fail(`missing CDN-Cache-Control / s-maxage (cdn="${cdnCc}" cc="${second.cc || first.cc}")`);
  }

  if (first.res.ok && second.res.ok && (second.cache === 'HIT' || second.cf === 'HIT' || first.cf === 'HIT')) {
    pass(
      `HTML warm ok (x-html-cache first=${first.cache || '-'} second=${second.cache || '-'}; cf=${first.cf || '-'}→${second.cf || '-'})`
    );
  } else if (
    first.res.ok &&
    second.res.ok &&
    (/s-maxage=\d+/i.test(second.cc || first.cc) || /max-age=\d+/i.test(cdnCc))
  ) {
    // 本地 preview / 未绑自定义域时可能无 Worker Cache 或 cf-cache-status；有长缓存头即算骨架通过
    pass(
      `HTML ok with cache intent headers (cache=${second.cache || 'none'}; cf=${second.cf || 'none'})`
    );
  } else {
    fail(
      `HTML status first=${first.res.status} second=${second.res.status} cache=${first.cache}/${second.cache}`
    );
  }
}

{
  const rev = await fetch(`${siteBase}/api/revalidate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, purge: 'chrome' }),
  });
  const revBody = await rev.json().catch(() => ({}));
  const revCc = rev.headers.get('cache-control') || '';
  if (/no-store/i.test(revCc)) pass('revalidate response is no-store');
  else fail(`revalidate should be no-store, got "${revCc}"`);

  if (rev.ok && revBody?.ok) {
    pass(
      `revalidate purged deleted=${revBody?.purged?.deleted ?? '-'} mode=${revBody?.purged?.mode ?? '-'} cf=${JSON.stringify(revBody?.purged?.cloudflare || {})}`
    );
  } else {
    fail(`revalidate status=${rev.status} body=${JSON.stringify(revBody)}`);
  }

  const status = await fetch(`${siteBase}/api/revalidate`);
  const statusBody = await status.json().catch(() => ({}));
  if (status.ok && statusBody?.ok) pass('GET /api/revalidate exposes lastPurge');
  else fail('GET /api/revalidate failed');
}

{
  for (const path of ['/robots.txt', '/sitemap.xml', '/llms.txt']) {
    const res = await fetch(`${siteBase}${path}`);
    if (res.ok) pass(`${path} ok`);
    else fail(`${path} status=${res.status}`);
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
  const ard = await fetch(`${siteBase}/.well-known/ard.json`);
  if (ard.status === 404) pass('.well-known/ard.json absent 404');
  else fail(`.well-known/ard.json expected 404, got ${ard.status}`);
}

if (failed) {
  console.error(`\naccept:cache FAILED (${failed})`);
  process.exit(1);
}
console.log('\naccept:cache OK');
