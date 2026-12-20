import { spawnSync } from 'node:child_process';

/** argv 优先；否则沿用父进程 CIZHENYU_DEPLOY_TARGET（WebDesign 生产构建注入）；默认 pages */
const target =
  String(process.argv[2] || '').trim() ||
  String(process.env.CIZHENYU_DEPLOY_TARGET || '').trim() ||
  'pages';
const env = { ...process.env, CIZHENYU_DEPLOY_TARGET: target };
const r = spawnSync('npx', ['astro', 'build'], { stdio: 'inherit', env, shell: true });
process.exit(r.status ?? 1);
