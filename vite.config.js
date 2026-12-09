import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes dist/precache-manifest.json listing every built JS, CSS and font file,
 * so the service worker can precache them at install time. The bundled fonts
 * are referenced only from CSS (not index.html), and the Devanagari font is only
 * requested when Hindi/Marathi text appears, so without this the app could look
 * different offline.
 */
function precacheManifest() {
  return {
    name: 'asha-awaaz-precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => /\.(js|css|woff2)$/.test(f))
        .map((f) => `/${f}`)
        .sort();
      this.emitFile({ type: 'asset', fileName: 'precache-manifest.json', source: JSON.stringify({ files }, null, 2) });
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheManifest()],
  // /api and the ANM dashboard live on the Node server (npm run server)
  server: { port: 3000, host: true, proxy: { '/api': 'http://localhost:4000', '/anm': 'http://localhost:4000' } },
  preview: { port: 3000, proxy: { '/api': 'http://localhost:4000', '/anm': 'http://localhost:4000' } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
