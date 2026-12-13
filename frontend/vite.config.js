import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Rendering / indexing note (SEO):
 * This app remains a Vite SPA (no Next.js migration). Google generally executes JS and
 * will see react-helmet-async metadata + JSON-LD. Dynamic /sitemap.xml is served by the
 * API and linked from robots.txt. Full HTML prerender (Puppeteer / prerender.io) can be
 * added later if non-JS crawlers need static shells — approve before introducing SSR.
 */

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

// FAQ admin API is new: until the updated backend is deployed to the live server, dev talks to
// the local backend (http://localhost:5000) for /api/faqs only. Once it is live, run with
// VITE_FAQ_PROXY_TARGET=live (or set it equal to the API target) to use the live FAQs again.
const FAQ_TARGET =
  process.env.VITE_FAQ_PROXY_TARGET === 'live'
    ? API_TARGET
    : process.env.VITE_FAQ_PROXY_TARGET || 'http://localhost:5000';
const isRemoteFaqTarget = /^https?:\/\//i.test(FAQ_TARGET) && !/localhost|127\.0\.0\.1/i.test(FAQ_TARGET);

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Must stay above '/api' — first matching prefix wins.
      '/api/faqs': {
        target: FAQ_TARGET,
        changeOrigin: true,
        secure: isRemoteFaqTarget,
        configure: stripLocalOrigin,
      },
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
