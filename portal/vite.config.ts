import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { demoSitePlugin } from './demo/vite-demo-plugin';

// The portal is served under /portal/ on the same domain as the static website.
//
// DEMO MODE (customer presentations only): `npm run demo` starts the dev server with --mode demo.
// Three independent guards keep it out of production:
//   1. building in demo mode throws (below);
//   2. the demo client is only wired in through an alias that exists in `serve` + demo mode;
//   3. scripts/check-no-demo.mjs fails the site build if any demo code/credentials reach dist/.
export default defineConfig(({ command, mode }) => {
  const demo = mode === 'demo';
  const preview = mode === 'preview';   // public, labelled demo build for customers (scripts/build-demo-preview.mjs)
  if (demo && command !== 'serve') throw new Error('Demo mode can only run on the local dev server, never in a build.');
  if (preview && process.env.PUBLIC_DEMO_PREVIEW !== 'yes-labelled-preview') throw new Error('The public demo preview can only be built with scripts/build-demo-preview.mjs.');
  return {
    base: preview ? './' : '/portal/',
    plugins: [react(), ...(demo ? [demoSitePlugin()] : [])],
    resolve: {
      alias: [
        ...(demo || preview ? [{ find: /^@\/lib\/supabase$/, replacement: path.resolve(__dirname, 'src/demo/client.ts') }] : []),
        { find: '@', replacement: path.resolve(__dirname, 'src') },
      ],
    },
    build: {
      outDir: preview ? path.resolve(__dirname, '../preview') : 'dist',
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: { output: { manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom'], supabase: ['@supabase/supabase-js'] } } },
    },
    server: demo ? { port: 5180, strictPort: true, host: 'localhost' } : undefined,
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
