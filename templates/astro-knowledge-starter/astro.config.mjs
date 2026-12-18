import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, sessionDrivers } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const root = path.dirname(fileURLToPath(import.meta.url));

function resolveDeployTargetFromConfig() {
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

const envTarget = String(process.env.CIZHENYU_DEPLOY_TARGET || '').trim();
const deployTarget = envTarget || resolveDeployTargetFromConfig() || 'pages';
const useWorkers = deployTarget === 'workers_static_assets';
const isProdBuild = Boolean(envTarget);
const useStatic = isProdBuild && !useWorkers;

export default defineConfig({
  output: useStatic ? 'static' : 'server',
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
      'import.meta.env.CIZHENYU_IS_PAGES': JSON.stringify(
        useStatic || (!useWorkers && isProdBuild) ? '1' : '0',
      ),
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
