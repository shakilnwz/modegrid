import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: 'public',
  server: {
    open: '/workbench.html',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        workbench: resolve(__dirname, 'workbench.html'),
        background: resolve(__dirname, 'src/background/service-worker.ts'),
        'frame-sync': resolve(__dirname, 'src/content/frame-sync.ts'),
        'touch-emulator': resolve(__dirname, 'src/content/touch-emulator.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === 'background' ||
          chunkInfo.name === 'frame-sync' ||
          chunkInfo.name === 'touch-emulator'
            ? '[name].js'
            : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
