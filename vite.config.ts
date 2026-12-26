import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  resolve: {
    dedupe: ['three'],
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('three') || id.includes('3d-force-graph') || id.includes('d3-force-3d')) {
            return 'graph-vendor';
          }
          if (id.includes('katex')) {
            return 'katex-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
