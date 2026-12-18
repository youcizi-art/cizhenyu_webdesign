import { spawnSync } from 'node:child_process';
const target = process.argv[2] || 'pages';
const env = { ...process.env, CIZHENYU_DEPLOY_TARGET: target };
const r = spawnSync('npx', ['astro', 'build'], { stdio: 'inherit', env, shell: true });
process.exit(r.status ?? 1);
