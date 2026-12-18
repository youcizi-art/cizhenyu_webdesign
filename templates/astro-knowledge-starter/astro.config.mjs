import path from 'node:path';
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
  return 'workers_static_assets';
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
