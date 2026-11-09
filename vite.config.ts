import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// API calls go to /api/v1. In development they are proxied to the VELA server
// (VITE_API_PROXY, default http://127.0.0.1:8088). In production, serve this app from the
// same domain as the server, or set VITE_API_BASE to the server's https address.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      proxy: { '/api': { target: env.VITE_API_PROXY || 'http://127.0.0.1:8088', changeOrigin: true } },
    },
    build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 900 },
  };
});
