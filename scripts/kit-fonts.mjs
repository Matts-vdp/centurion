// Copies the page kit's fonts (kit/fonts.json) from @fontsource into kit/fonts/, which is not in git.
// Runs as part of `npm run build`; the bake falls back to @fontsource itself when the copy is missing.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'package.json'));
const { fonts } = JSON.parse(readFileSync(path.join(root, 'kit', 'fonts.json'), 'utf8'));
const out = path.join(root, 'kit', 'fonts');
mkdirSync(out, { recursive: true });
for (const [name, from] of Object.entries(fonts)) copyFileSync(require.resolve(from), path.join(out, name));
console.log(`Copied ${Object.keys(fonts).length} fonts to kit/fonts/`);
