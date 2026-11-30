import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5176,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  build: {
    sourcemap: true,
    // Raise chunk size warning threshold — maplibre-gl is intentionally large
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      // maplibre-gl is loaded as a CDN global in index.html — exclude from bundle entirely
      external: ['maplibre-gl'],
      output: {
        globals: {
          'maplibre-gl': 'maplibregl',
        },
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@tanstack/react-query')) {
              return 'query-vendor';
            }
            if (
              id.includes('react') ||
              id.includes('@emotion') ||
              id.includes('@mui')
            ) {
              return 'ui-vendor';
            }
          }
        },
      },
    },
  },
});
