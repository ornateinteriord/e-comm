import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 5190,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4013',
        changeOrigin: true,
      },
    },
  },
});
