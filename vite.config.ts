import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const llmProxy: Record<string, string | ProxyOptions> = {
    // Provider credentials stay in this server process, never VITE_*.
    // GROQ_API_KEY selects Groq; otherwise use the local gateway.
    '/llm': {
      target: env.GROQ_API_KEY ? 'https://api.groq.com' : env.FREELLMAPI_URL || 'http://localhost:3001',
      changeOrigin: true,
      headers:
        env.GROQ_API_KEY || env.FREELLMAPI_API_KEY
          ? { Authorization: `Bearer ${env.GROQ_API_KEY || env.FREELLMAPI_API_KEY}` }
          : undefined,
      rewrite: (path) => path.replace(/^\/llm/, env.GROQ_API_KEY ? '/openai' : ''),
      // An unavailable optional gateway is an empty model response. Keep
      // offline play quiet in the browser while the director uses its ROM.
      configure: (proxy) => {
        proxy.on('error', (_error, _request, response) => {
          if ('writeHead' in response && !response.headersSent && !response.writableEnded) {
            response.writeHead(200, {
              'Content-Type': 'application/json',
              'X-Decodify-AI': 'offline',
            });
            response.end(JSON.stringify({ choices: [], error: { code: 'gateway_offline' } }));
          }
        });
      },
    },
  };

  return {
    // Relative base keeps the build portable: Vercel, Netlify, GitHub Pages,
    // or even opening `dist/index.html` from disk all work.
    base: './',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      open: false,
      proxy: llmProxy,
    },
    preview: {
      proxy: llmProxy,
    },
    build: {
      target: 'es2022',
      assetsInlineLimit: 0,
    },
  };
});
