// Bundles highlight.js (the UI's languages: common, plus dockerfile and powershell) into kit/highlight.js, which is
// not in git. It sets globalThis.hljs. The server puts it before kit.js in a page; the bake runs it to highlight
// Code excerpts and pasted code, so standalone copies need no highlighter. Runs as part of `npm run build`.
// esbuild comes with tsx and vite.
import { build } from 'esbuild';
import { statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outfile = path.join(root, 'kit', 'highlight.js');
await build({
  stdin: {
    contents: `
      import hljs from 'highlight.js/lib/common';
      import dockerfile from 'highlight.js/lib/languages/dockerfile';
      import powershell from 'highlight.js/lib/languages/powershell';
      hljs.registerLanguage('dockerfile', dockerfile);
      hljs.registerLanguage('powershell', powershell);
      globalThis.hljs = hljs;
    `,
    resolveDir: root,
    sourcefile: 'kit-highlight-entry.js',
  },
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  legalComments: 'inline',
  banner: { js: '/* highlight.js for the page kit, built by scripts/kit-highlight.mjs (BSD-3-Clause) */' },
  outfile,
  logLevel: 'warning',
});
console.log(`Bundled highlight.js to kit/highlight.js (${Math.round(statSync(outfile).size / 1024)} KB)`);
