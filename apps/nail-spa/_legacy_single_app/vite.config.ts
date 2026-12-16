import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const NAIL_SPA_DEV_PORT = 8040;
const CORE_SERVER_PORT = 4000;
const PROXY_TIMEOUT_MS = 30000;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget =
    process.env.VITE_SERVER_URL || env.VITE_SERVER_URL || `http://127.0.0.1:${CORE_SERVER_PORT}`;

  // Same Core Server (TikTok connector hub) as drink-bar: REST under /api, live events over socket.io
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
    server: {
      port: NAIL_SPA_DEV_PORT,
      host: true,
      allowedHosts: true,
      proxy,
    },
    preview: {
      port: NAIL_SPA_DEV_PORT,
      host: true,
      allowedHosts: true,
      proxy,
    },
    build: {
      chunkSizeWarningLimit: 1600,
      rollupOptions: {
        output: {
          manualChunks: (id: string) => {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('three-vrm')) return 'vendor-vrm';
            if (id.includes('@react-three')) return 'vendor-r3f';
            if (id.includes('/three/')) return 'vendor-three';
            return 'vendor';
          },
        },
      },
    },
  };
});
