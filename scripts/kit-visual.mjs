// Bundles the visual blocks' parser and renderer (src/visual.ts, src/visualrender.ts) with their stylesheet
// (src/visual.css) into kit/visual.js, which is not in git. It sets globalThis.CenturionVisual; kit.js draws a page's
// <c-visual> elements with it. The server and the bake put it before kit.js in pages that have one. Runs as part of
// `npm run build`; src/bake.ts builds the same bundle in memory in a checkout that hasn't run it.
// esbuild comes with tsx and vite.
import { statSync } from 'node:fs';
import path from 'node:path';
import { visualBundleOptions } from './kit-visual-options.mjs';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const outfile = path.join(root, 'kit', 'visual.js');
await build({ ...visualBundleOptions(root), outfile, logLevel: 'warning' });
console.log(`Bundled the visual renderer to kit/visual.js (${Math.round(statSync(outfile).size / 1024)} KB)`);
