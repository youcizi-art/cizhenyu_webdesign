import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const root = 'D:/cizhenyu/sites/yczme/.webdesign/checkpoints';
const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'));
const snaps = index.snaps || [];

function readBlob(hash) {
  if (!hash || typeof hash !== 'string') return null;
  const p = join(root, 'blobs', hash.slice(0, 2), hash);
  if (!existsSync(p)) return null;
  let buf = readFileSync(p);
  try {
    buf = gunzipSync(buf);
  } catch {
    // plain
  }
  return buf.toString('utf8');
}

function classify(txt) {
  if (!txt) return null;
  return {
    help2: txt.includes('"帮助"'),
    about2: txt.includes('"关于"') && !txt.includes('"关于我们"') && !txt.includes('"关于磁帧鱼"'),
    aboutUs: txt.includes('关于我们'),
    aboutBrand: txt.includes('关于磁帧鱼'),
    download4: txt.includes('资料下载'),
    download2: txt.includes('"下载"'),
    news4: txt.includes('资讯文章'),
    news2: txt.includes('"资讯"'),
  };
}

function findHashes(snap) {
  const out = { nav: null, cfg: null, keys: [] };
  const candidates = [snap.files, snap.tree, snap.entries, snap.blobs, snap.paths];
  for (const files of candidates) {
    if (!files || typeof files !== 'object') continue;
    if (Array.isArray(files)) {
      for (const f of files) {
        const p = String(f.path || f.rel || f.file || f || '');
        const h = f.hash || f.sha || f.blob;
        out.keys.push(p);
        if (p.replace(/\\/g, '/').endsWith('seed/nav_menu_item.json')) out.nav = h;
        if (p.replace(/\\/g, '/').endsWith('src/data/site.config.json')) out.cfg = h;
      }
    } else {
      for (const [k, v] of Object.entries(files)) {
        out.keys.push(k);
        const p = k.replace(/\\/g, '/');
        const h = typeof v === 'string' ? v : v?.hash || v?.sha;
        if (p.endsWith('seed/nav_menu_item.json') || p.includes('/nav_menu_item.json')) out.nav = h;
        if (p.endsWith('src/data/site.config.json') || p.endsWith('/site.config.json')) out.cfg = h;
      }
    }
  }
  return out;
}

for (const s of snaps) {
  const snapPath = join(root, 'snaps', `${s.id}.json`);
  if (!existsSync(snapPath)) {
    console.log(JSON.stringify({ id: s.id, missing: true }));
    continue;
  }
  const snap = JSON.parse(readFileSync(snapPath, 'utf8'));
  const { nav, cfg, keys } = findHashes(snap);
  const navTxt = readBlob(nav);
  const cfgTxt = readBlob(cfg);
  console.log(
    JSON.stringify({
      id: s.id,
      at: s.createdAt,
      label: String(s.label || '').slice(0, 70),
      topKeys: Object.keys(snap).slice(0, 15),
      matched: keys.filter((k) => /nav_menu_item|site\.config/.test(k)).slice(0, 6),
      navHash: nav ? String(nav).slice(0, 12) : null,
      cfgHash: cfg ? String(cfg).slice(0, 12) : null,
      nav: classify(navTxt),
      cfg: classify(cfgTxt),
    }),
  );
}

// Also scan current disk
const curNav = readFileSync('D:/cizhenyu/sites/yczme/seed/nav_menu_item.json', 'utf8');
const curCfg = readFileSync('D:/cizhenyu/sites/yczme/src/data/site.config.json', 'utf8');
console.log(JSON.stringify({ id: 'CURRENT_DISK', nav: classify(curNav), cfg: classify(curCfg) }));
