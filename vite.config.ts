import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Work around upstream three-render-objects@1.46.1 calling `t.remove()` on
// @tweenjs/tween.js Tween instances (removed in v23; `tweenGroup.remove(t)` is required).
const CANCEL_TWEEN_RE =
  /(_cancelCameraTweens\s*:\s*function\s*\(state\)\s*\{[\s\S]*?state\[tKey\]\s*=\s*undefined;\s*)t\.remove\(\);/;
const CANCEL_TWEEN_REPLACEMENT = '$1t.stop(); state.tweenGroup.remove(t);';

function fixThreeRenderObjectsCancelTweens(): Plugin {
  return {
    name: 'fix-three-render-objects-cancel-tweens',
    transform(code, id) {
      if (id.includes('three-render-objects') && CANCEL_TWEEN_RE.test(code)) {
        return {
          code: code.replace(CANCEL_TWEEN_RE, CANCEL_TWEEN_REPLACEMENT),
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [fixThreeRenderObjectsCancelTweens()],
  optimizeDeps: {
    esbuildOptions: {
      plugins: [
        {
          name: 'fix-three-render-objects-cancel-tweens',
          setup(build) {
            build.onLoad({ filter: /three-render-objects/ }, async (args) => {
              if (!/\.(m|c)?js$/.test(args.path)) return null;
              const code = await fs.promises.readFile(args.path, 'utf8');
              if (!CANCEL_TWEEN_RE.test(code)) return null;
              return {
                contents: code.replace(CANCEL_TWEEN_RE, CANCEL_TWEEN_REPLACEMENT),
                loader: 'js',
              };
            });
          },
        },
      ],
    },
  },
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
