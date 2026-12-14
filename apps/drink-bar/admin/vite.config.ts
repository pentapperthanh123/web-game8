import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { DRINK_BAR_PORTS } from '../shared/config';
import { drinkBarGoogleTtsPlugin } from '../shared/viteTtsPlugin';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget =
    process.env.VITE_SERVER_URL ||
    env.VITE_SERVER_URL ||
    `http://127.0.0.1:${DRINK_BAR_PORTS.SERVER}`;
  const clientTarget = `http://127.0.0.1:${DRINK_BAR_PORTS.CLIENT}`;

  const proxy = {
    '/api/drinkbar-sync': {
      target: clientTarget,
      changeOrigin: true,
      proxyTimeout: 3000,
      timeout: 3000,
    },
    '/socket.io': {
      target: backendTarget,
      ws: true,
      changeOrigin: true,
      proxyTimeout: 30000,
      timeout: 30000,
    },
    '/api': {
      target: backendTarget,
      changeOrigin: true,
      proxyTimeout: 30000,
      timeout: 30000,
    },
  };

  return {
    plugins: [react(), tailwindcss(), drinkBarGoogleTtsPlugin()],
    resolve: {
      alias: {
        '@shared': path.resolve(__dirname, '../shared'),
        // Shared TikTok LIVE TTS safety filter (isomorphic, lives with the server's moderation code)
        '@tts-safety': path.resolve(__dirname, '../../../server/src/moderation/ttsSafety'),
        // Drink-bar dialogue composer + knowledge packs (isomorphic, lives in apps/drink-bar/shared/dialogue)
        '@dialogue': path.resolve(__dirname, '../shared/dialogue'),
      },
    },
    server: {
      port: DRINK_BAR_PORTS.ADMIN,
      host: true,
      allowedHosts: true,
      proxy,
    },
    preview: {
      port: DRINK_BAR_PORTS.ADMIN,
      host: true,
      allowedHosts: true,
      proxy,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'zustand'],
            'vendor-icons': ['lucide-react'],
            'vendor-socket': ['socket.io-client'],
          },
        },
      },
    },
  };
});
