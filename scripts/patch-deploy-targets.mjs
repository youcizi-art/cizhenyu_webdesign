/**
 * One-shot: dual deployTarget builds + nav seed stubs for all Astro starters.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'templates');
const templates = readdirSync(root).filter((d) => d.startsWith('astro-'));
const workersDefault = new Set(['astro-forum-starter', 'astro-knowledge-starter']);

function astroConfig(defaultTarget) {
  return `import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, sessionDrivers } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const root = path.dirname(fileURLToPath(import.meta.url));

function resolveDeployTarget() {
  const env = String(process.env.CIZHENYU_DEPLOY_TARGET || '').trim();
  if (env === 'pages' || env === 'workers_static_assets') return env;
  const cfgPath = path.join(root, 'src', 'data', 'site.config.json');
  if (existsSync(cfgPath)) {
    try {
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
      if (cfg.deployTarget === 'pages' || cfg.deployTarget === 'workers_static_assets') {
        return cfg.deployTarget;
      }
    } catch {
      // ignore
    }
  }
  return '${defaultTarget}';
}

const deployTarget = resolveDeployTarget();
const useWorkers = deployTarget === 'workers_static_assets';

export default defineConfig({
  output: useWorkers ? 'server' : 'static',
  integrations: [react()],
  ...(useWorkers
    ? {
        session: { driver: sessionDrivers.lruCache() },
        adapter: cloudflare({
          imageService: 'passthrough',
          persistState: false,
          platformProxy: { enabled: true },
        }),
      }
    : {}),
  vite: {
    plugins: [tailwindcss()],
    define: {
      'import.meta.env.CIZHENYU_IS_PAGES': JSON.stringify(useWorkers ? '0' : '1'),
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.join(root, 'src'),
        '@seed': path.join(root, 'seed'),
      },
    },
  },
  server: {
    port: 4321,
  },
});
`;
}

const buildScript = `import { spawnSync } from 'node:child_process';
const target = process.argv[2] || 'pages';
const env = { ...process.env, CIZHENYU_DEPLOY_TARGET: target };
const r = spawnSync('npx', ['astro', 'build'], { stdio: 'inherit', env, shell: true });
process.exit(r.status ?? 1);
`;

function walkSrc(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walkSrc(p, acc);
    else if (/\.(ts|astro|js)$/.test(ent.name)) acc.push(p);
  }
  return acc;
}

for (const t of templates) {
  const dir = join(root, t);
  const defaultTarget = workersDefault.has(t) ? 'workers_static_assets' : 'pages';
  writeFileSync(join(dir, 'astro.config.mjs'), astroConfig(defaultTarget));
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  writeFileSync(join(dir, 'scripts', 'build-with-target.mjs'), buildScript);

  const pkgPath = join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.scripts = pkg.scripts || {};
  pkg.scripts.build = `node ./scripts/build-with-target.mjs ${defaultTarget}`;
  pkg.scripts['build:pages'] = 'node ./scripts/build-with-target.mjs pages';
  pkg.scripts['build:workers'] = 'node ./scripts/build-with-target.mjs workers_static_assets';
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  const cfgPath = join(dir, 'src', 'data', 'site.config.json');
  if (existsSync(cfgPath)) {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    cfg.deployTarget = defaultTarget;
    writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`);
  }

  for (const file of walkSrc(join(dir, 'src'))) {
    let raw = readFileSync(file, 'utf8');
    if (!raw.includes('export const prerender = false')) continue;
    raw = raw.replace(
      /export const prerender = false;?/g,
      "export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';",
    );
    writeFileSync(file, raw);
  }

  const manPath = join(dir, 'seed', 'seed.manifest.json');
  if (existsSync(manPath)) {
    const man = JSON.parse(readFileSync(manPath, 'utf8'));
    const order = Array.isArray(man.seedOrder) ? [...man.seedOrder] : [];
    const withoutNav = order.filter((x) => x !== 'nav_menu.json' && x !== 'nav_menu_item.json');
    const next = [];
    let inserted = false;
    for (const f of withoutNav) {
      next.push(f);
      if (f === 'company_info.json' && !inserted) {
        next.push('nav_menu.json', 'nav_menu_item.json');
        inserted = true;
      }
    }
    if (!inserted) next.unshift('nav_menu.json', 'nav_menu_item.json');
    man.seedOrder = next;
    writeFileSync(manPath, `${JSON.stringify(man, null, 2)}\n`);
  }

  const locales = ['en-US', 'zh-CN'];
  const ns = 'b2b';
  const navMenu = {
    collectionSlug: `${ns}_nav_menu`,
    items: [
      {
        languageGroupKey: `${ns}-nav-menu-header`,
        locales: Object.fromEntries(
          locales.map((l) => [
            l,
            {
              name: l.startsWith('zh') ? '主导航' : 'Primary navigation',
              location: 'header',
              status: 'published',
            },
          ]),
        ),
      },
    ],
  };
  const navItems = {
    collectionSlug: `${ns}_nav_menu_item`,
    items: [
      {
        languageGroupKey: `${ns}-nav-item-home`,
        locales: Object.fromEntries(
          locales.map((l) => [
            l,
            {
              label: l.startsWith('zh') ? '首页' : 'Home',
              href: '/',
              sort_order: 0,
              status: 'published',
              menu_location: 'header',
              menu_key: 'header',
            },
          ]),
        ),
      },
    ],
  };
  mkdirSync(join(dir, 'seed'), { recursive: true });
  if (!existsSync(join(dir, 'seed', 'nav_menu.json'))) {
    writeFileSync(join(dir, 'seed', 'nav_menu.json'), `${JSON.stringify(navMenu, null, 2)}\n`);
  }
  if (!existsSync(join(dir, 'seed', 'nav_menu_item.json'))) {
    writeFileSync(join(dir, 'seed', 'nav_menu_item.json'), `${JSON.stringify(navItems, null, 2)}\n`);
  }
  console.log('patched', t, 'default=', defaultTarget);
}
