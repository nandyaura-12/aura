import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Rendering / indexing note (SEO):
 * This app remains a Vite SPA (no Next.js migration). Google generally executes JS and
 * will see react-helmet-async metadata + JSON-LD. Dynamic /sitemap.xml is served by the
 * API and linked from robots.txt. Full HTML prerender (Puppeteer / prerender.io) can be
 * added later if non-JS crawlers need static shells — approve before introducing SSR.
 */

export default defineConfig(({ mode }) => {
  // Local Vite → local backend by default. Production builds still use VITE_API_URL.
  // Override with VITE_PROXY_TARGET if a different API host is needed during development.
  const env = loadEnv(mode, process.cwd(), '');
  const API_TARGET =
    env.VITE_PROXY_TARGET || process.env.VITE_PROXY_TARGET || 'http://localhost:5000';
  const isRemoteTarget = /^https?:\/\//i.test(API_TARGET) && !/localhost|127\.0\.0\.1/i.test(API_TARGET);

  /** Live API rejects browser Origin from localhost — strip it on the proxy hop. */
  const stripLocalOrigin = (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      proxyReq.removeHeader('origin');
      proxyReq.removeHeader('referer');
    });
  };

  const FAQ_TARGET =
    env.VITE_FAQ_PROXY_TARGET === 'live' || process.env.VITE_FAQ_PROXY_TARGET === 'live'
      ? API_TARGET
      : env.VITE_FAQ_PROXY_TARGET || process.env.VITE_FAQ_PROXY_TARGET || API_TARGET;
  const isRemoteFaqTarget = /^https?:\/\//i.test(FAQ_TARGET) && !/localhost|127\.0\.0\.1/i.test(FAQ_TARGET);

  return {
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
  };
});
