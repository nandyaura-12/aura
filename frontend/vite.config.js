import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local Vite → live API by default (same data as production; no local Mongo needed).
// Use VITE_PROXY_TARGET=http://localhost:5000 for a fully local backend.
const API_TARGET = process.env.VITE_PROXY_TARGET || 'https://api.nandysaura.com';
const isRemoteTarget = /^https?:\/\//i.test(API_TARGET) && !/localhost|127\.0\.0\.1/i.test(API_TARGET);

/** Live API rejects browser Origin from localhost — strip it on the proxy hop. */
const stripLocalOrigin = (proxy) => {
  proxy.on('proxyReq', (proxyReq) => {
    proxyReq.removeHeader('origin');
    proxyReq.removeHeader('referer');
  });
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
        secure: isRemoteTarget,
        configure: stripLocalOrigin,
      },
      '/uploads': {
        target: API_TARGET,
        changeOrigin: true,
        secure: isRemoteTarget,
        configure: stripLocalOrigin,
      },
    },
  },
});
