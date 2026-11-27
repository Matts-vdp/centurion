// The esbuild options of kit/visual.js, shared by scripts/kit-visual.mjs (the build) and src/bake.ts (in memory,
// when the bundle is missing).
import path from 'node:path';

export function visualBundleOptions(root) {
  return {
    stdin: {
      contents: `
        import { parseVisual, VISUAL_ELEMENTS } from './src/visual.ts';
        import { renderVisual, syncVisualQuestions, codeHtml, visualCodeKey, defaultLinkInfo, nameHue } from './src/visualrender.ts';
        import css from './src/visual.css';
        globalThis.CenturionVisual = { version: 1, parseVisual, renderVisual, syncVisualQuestions, codeHtml, visualCodeKey, defaultLinkInfo, nameHue, css, elements: Object.keys(VISUAL_ELEMENTS) };
      `,
      resolveDir: root,
      sourcefile: 'kit-visual-entry.js',
      loader: 'js',
    },
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2022',
    loader: { '.css': 'text' },
    // The renderer imports its siblings with .js, as NodeNext wants; the files are .ts.
    resolveExtensions: ['.ts', '.js'],
    plugins: [
      {
        name: 'ts-from-js',
        setup(b) {
          b.onResolve({ filter: /^\.\/.*\.js$/ }, (args) => (args.importer.endsWith('.ts') ? { path: path.join(args.resolveDir, args.path.replace(/\.js$/, '.ts')) } : undefined));
        },
      },
    ],
    legalComments: 'inline',
    banner: { js: '/* Centurion visual blocks for the page kit, built by scripts/kit-visual.mjs. Icons from Lucide (ISC). */' },
  };
}
