import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { checkHtmlBlock, htmlBlockTooLarge } from '../../src/pagecheck-text';
import { followVisualLink, type VisualCtx } from './Visual';

const CHANNEL = 'centurion-html';
const MAX_HEIGHT = 8192;

function currentTheme() {
  const theme = document.documentElement.getAttribute('data-theme');
  return theme === 'light' || theme === 'dark' ? theme : null;
}

export function HtmlBlock({ source, live, context }: { source: string; live: boolean; context: VisualCtx }) {
  const issues = useMemo(() => checkHtmlBlock(source), [source]);
  const [showSource, setShowSource] = useState(false);
  const [failed, setFailed] = useState(false);
  if (live && issues.length) return <figure className="html-block"><div className="visual-drawing">Drawing…</div></figure>;

  const sourceOnly = failed || htmlBlockTooLarge(source);
  const partial = !sourceOnly && issues.length > 0;
  return (
    <figure className="html-block">
      <figcaption className="visual-head">
        {partial && <span className="visual-broken" title={issues.map(({ line, message }) => `line ${line}: ${message}`).join('\n')}>Couldn't draw part of this</span>}
        {sourceOnly
          ? <span className="visual-broken">This visual could not be drawn; here is its source.</span>
          : <button type="button" className="visual-toggle shown" aria-pressed={showSource} onClick={() => setShowSource(!showSource)}>{showSource ? 'Visual' : 'Source'}</button>}
      </figcaption>
      {(sourceOnly || showSource) && <pre className="code-plain visual-source">{source}</pre>}
      {!sourceOnly && <HtmlFrame source={source} hidden={showSource} context={context} onError={() => setFailed(true)} />}
    </figure>
  );
}

function HtmlFrame({ source, hidden, context, onError }: { source: string; hidden: boolean; context: VisualCtx; onError: () => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ context, onError });
  latest.current = { context, onError };
  const [doc, setDoc] = useState<string | null>(null);
  const [height, setHeight] = useState(72);

  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    let stopped = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      import('./htmlBlockDocument').then(
        ({ htmlBlockDocument }) => { if (!stopped) setDoc(htmlBlockDocument(source, currentTheme(), MAX_HEIGHT)); },
        () => { if (!stopped) latest.current.onError(); },
      );
    });
    observer.observe(el);
    return () => {
      stopped = true;
      observer.disconnect();
    };
  }, [source]);

  const sendTheme = () => frame.current?.contentWindow?.postMessage({ channel: CHANNEL, type: 'theme', theme: currentTheme() }, '*');
  useLayoutEffect(() => {
    if (!doc) return;
    const receive = (e: MessageEvent) => {
      const child = frame.current?.contentWindow;
      if (!child || e.source !== child || e.origin !== 'null') return;
      const message = e.data;
      if (!message || typeof message !== 'object' || message.channel !== CHANNEL || Object.keys(message).length !== 3) return;
      if (message.type === 'height' && Number.isSafeInteger(message.height) && message.height >= 0) {
        setHeight(Math.max(1, Math.min(MAX_HEIGHT, message.height)));
      } else if (message.type === 'link' && typeof message.link === 'string' && navigator.userActivation?.isActive) {
        const link = allowedLink(message.link);
        if (link && !followVisualLink(link, latest.current.context)) window.open(link, '_blank', 'noopener,noreferrer');
      }
    };
    window.addEventListener('message', receive);
    const observer = new MutationObserver(sendTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      window.removeEventListener('message', receive);
      observer.disconnect();
    };
  }, [doc]);

  return (
    <div ref={slot} hidden={hidden} style={{ minHeight: doc ? undefined : height }}>
      {doc && <iframe ref={frame} className="html-block-frame" title="HTML visual" srcDoc={doc} height={height} sandbox="allow-scripts" referrerPolicy="no-referrer" onLoad={sendTheme} />}
    </div>
  );
}

function allowedLink(value: string): string | null {
  if (value.length > 4096 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  const link = value.trim();
  if (/^(file|expert):\S/i.test(link)) return link.replace(/^[^:]+/, (scheme) => scheme.toLowerCase());
  if (!/^https?:\/\//i.test(link)) return null;
  const url = URL.parse(link);
  return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : null;
}
