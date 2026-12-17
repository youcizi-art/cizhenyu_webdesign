import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = path.dirname(fileURLToPath(import.meta.url));

// 本机联调开关：设置 LOCAL_EMBEDS=1 且本机存在同盘源码时直连热更新；默认/发版一律走 node_modules 中的 GitHub 锁定版本
const localEmbedsDir = process.env.LOCAL_EMBEDS_DIR || path.resolve(root, '../../../workstage/embeds');
const useLocalEmbeds = process.env.LOCAL_EMBEDS === '1' && fs.existsSync(path.join(localEmbedsDir, 'src/index.ts'));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    // 强制 @cizhenyu/workbench-embeds 与宿主共用唯一一份 react / react-dom
    preserveSymlinks: true,
    dedupe: ['react', 'react-dom'],
    alias: {
      react: path.resolve(root, 'node_modules/react'),
      'react-dom': path.resolve(root, 'node_modules/react-dom'),
      ...(useLocalEmbeds
        ? {
            '@cizhenyu/workbench-embeds/model-policy': path.join(localEmbedsDir, 'src/model-policy/index.ts'),
            '@cizhenyu/workbench-embeds/agent-chat': path.join(localEmbedsDir, 'src/agent-chat/index.ts'),
            '@cizhenyu/workbench-embeds': path.join(localEmbedsDir, 'src/index.ts'),
          }
        : {}),
    },
  },
  optimizeDeps: {
    exclude: ['@cizhenyu/workbench-embeds'],
  },
  build: {
    outDir: path.resolve(root, '../public'),
    emptyOutDir: true,
  },
  server: {
    port: 5190,
    proxy: {
      '/api': 'http://127.0.0.1:20190',
      '/health': 'http://127.0.0.1:20190',
    },
  },
});
