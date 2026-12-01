import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local Vite → live API (avoids Atlas IP + CORS). Same-origin /api & /uploads via proxy.
const API_TARGET = process.env.VITE_PROXY_TARGET || 'https://api.nandysaura.com';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
      },
      '/uploads': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
      },
    },
  },
});
