import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { buildMermaidConfig } from './mermaidConfig';

// Mermaid code blocks in Markdown (replies and .md files), drawn as diagrams. Mermaid is large, so it loads
// the first time a diagram appears.

type MermaidApi = (typeof import('mermaid'))['default'];

let loading: Promise<MermaidApi> | null = null;
const load = (): Promise<MermaidApi> => (loading ??= import('mermaid').then((m) => m.default));

// One render at a time: initialize() is global, and each render reads the theme it set.
let queue: Promise<unknown> = Promise.resolve();
let counter = 0;

export type DiagramTheme = 'light' | 'dark';

/** An explicit theme is for a page rendering, including the export variant opposite to the app's theme. */
export function renderMermaid(code: string, page?: { theme: DiagramTheme; key: string }): Promise<string> {
  const job = queue.then(async () => {
    const mermaid = await load();
    const id = page ? `mermaid-page-${page.key}-${page.theme}` : `mermaid-${++counter}`;
    if (page) {
      const tokens = Object.assign(document.createElement('div'), { className: 'mermaid-theme', hidden: true });
      tokens.dataset.theme = page.theme;
      document.body.append(tokens);
      const config = buildMermaidConfig(tokens);
      tokens.remove();
      mermaid.initialize({
        ...config,
        suppressErrorRendering: true,
        // Keep page directives from changing the app's styling, security or portable SVG references.
        secure: [...(mermaid.mermaidAPI.defaultConfig.secure ?? []), ...Object.keys(config), 'arrowMarkerAbsolute'],
      });
    } else {
      mermaid.initialize(buildMermaidConfig());
    }
    try {
      return (await mermaid.render(id, code)).svg;
    } finally {
      // A failed render leaves its scratch element in the body.
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
  queue = job.catch(() => undefined);
  return job;
}

// ---------- the theme, so diagrams redraw when it changes ----------

let themeVersion = 0;
const themeListeners = new Set<() => void>();
let themeWatching = false;

function watchTheme(): void {
  if (themeWatching) return;
  themeWatching = true;
  const bump = () => {
    themeVersion++;
    for (const fn of themeListeners) fn();
  };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bump);
  new MutationObserver(bump).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

function useThemeVersion(): number {
  return useSyncExternalStore(
    (fn) => {
      watchTheme();
      themeListeners.add(fn);
      return () => themeListeners.delete(fn);
    },
    () => themeVersion,
  );
}

/** The diagram's own width, from its viewBox. */
function naturalWidth(svg: string): number {
  const m = /viewBox="[-\d.]+\s+[-\d.]+\s+([\d.]+)/.exec(svg);
  return m ? Math.ceil(Number(m[1])) : 0;
}

// ---------- the block ----------

/** A Mermaid diagram; `fallback` (the ordinary code block) shows its source, and stands in when it fails. */
export function MermaidBlock({ code, fallback }: { code: string; fallback: ReactNode }) {
  const theme = useThemeVersion();
  const [result, setResult] = useState<{ svg: string } | { error: string } | null>(null);
  const [source, setSource] = useState(false);

  useEffect(() => {
    let live = true;
    renderMermaid(code).then(
      (svg) => live && setResult({ svg }),
      (err: unknown) => live && setResult({ error: (err instanceof Error ? err.message : String(err)).split('\n')[0] }),
    );
    return () => {
      live = false;
    };
  }, [code, theme]);

  if (result && 'error' in result) {
    return (
      <div className="mermaid-block">
        <div className="visual-broken" title={result.error}>
          This diagram could not be drawn; here is its source.
        </div>
        {fallback}
      </div>
    );
  }
  return (
    <figure className="visual mermaid-block">
      <figcaption className="visual-head">
        <button className="visual-toggle" aria-pressed={source} onClick={() => setSource((s) => !s)}>
          {source ? 'Diagram' : 'Source'}
        </button>
      </figcaption>
      {source ? (
        fallback
      ) : result ? (
        // Mermaid's strict mode sanitizes its SVG output.
        <div
          className="mermaid-diagram"
          style={{ '--natural': `${naturalWidth(result.svg)}px` } as CSSProperties}
          dangerouslySetInnerHTML={{ __html: result.svg }}
        />
      ) : (
        <div className="mermaid-diagram loading">Drawing the diagram…</div>
      )}
    </figure>
  );
}
