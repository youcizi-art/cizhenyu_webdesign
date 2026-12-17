import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    // 强制 @cizhenyu/workbench-embeds 与宿主共用唯一一份 react / react-dom，本地 file: 软链时走宿主 node_modules
    preserveSymlinks: true,
    dedupe: ['react', 'react-dom'],
    alias: {
      react: path.resolve(root, 'node_modules/react'),
      'react-dom': path.resolve(root, 'node_modules/react-dom'),
    },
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
