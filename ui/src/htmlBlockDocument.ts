import pageCss from '../../kit/page.css?raw';
import kit from '../../kit/kit.js?raw';
import visual from '../../kit/visual.js?raw';
import bridge from '../../kit/bridge.js?raw';
import { wrapVisuals } from '../../src/pagevisual';

const fonts = import.meta.glob<string>('../../kit/fonts/*.woff2', { eager: true, import: 'default', query: '?inline' });
const css = pageCss.replace(/url\(fonts\/([^)]*)\)/g, (_, name: string) => `url(${fonts[`../../kit/fonts/${name}`] ?? 'data:,'})`);
const csp = "default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
const script = (js: string) => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;

/** The policy and the bridge are parsed before any reply content. No host data is embedded beyond the theme. */
export function htmlBlockDocument(source: string, theme: 'light' | 'dark' | null, maxHeight: number): string {
  return `<!doctype html>
<html lang="en" data-c-embed="reply"${theme ? ` data-theme="${theme}"` : ''}>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
:root { accent-color: var(--accent); overflow: hidden; }
body { display: flow-root; background: transparent; padding: 3px 0; max-height: ${maxHeight}px; overflow: auto; }
svg, img { max-width: 100%; }
</style>
${script(visual)}
${script(kit)}
${script(bridge)}
</head><body>
${wrapVisuals(source)}
</body></html>`;
}
