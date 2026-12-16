import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { NAIL_SPA_PORTS, PROXY_TIMEOUT_MS } from '../shared/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget =
    process.env.VITE_SERVER_URL || env.VITE_SERVER_URL || `http://127.0.0.1:${NAIL_SPA_PORTS.SERVER}`;

  // Commands / state relay and the TikTok connector live on the Core Server hub
  const proxy = {
    '/socket.io': {
      target: backendTarget,
      ws: true,
      changeOrigin: true,
      proxyTimeout: PROXY_TIMEOUT_MS,
      timeout: PROXY_TIMEOUT_MS,
    },
    '/api': {
      target: backendTarget,
      changeOrigin: true,
      proxyTimeout: PROXY_TIMEOUT_MS,
      timeout: PROXY_TIMEOUT_MS,
    },
  };

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@shared': path.resolve(__dirname, '../shared'),
      },
    },
    server: {
      port: NAIL_SPA_PORTS.ADMIN,
      host: true,
      allowedHosts: true,
      proxy,
    },
    preview: {
      port: NAIL_SPA_PORTS.ADMIN,
      host: true,
      allowedHosts: true,
      proxy,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id: string) => {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('socket.io') || id.includes('engine.io')) return 'vendor-socket';
            return 'vendor';
          },
        },
      },
    },
  };
});
