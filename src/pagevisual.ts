/** Walks page visuals without treating examples in comments, raw HTML elements or attributes as components. */
type PageVisual = {
  open: string; body: string; close: string; offset: number;
};

const TAG_END = /(?:"[^"]*"|'[^']*'|[^'">])*?>/.source;
const SOURCE_START = /\s*<script\b(?=[^>]*\stype\s*=\s*(?:"text\/x-visual"|'text\/x-visual'|text\/x-visual(?=[\s>])))/.source + TAG_END;
const SOURCE_OPEN = new RegExp(`^${SOURCE_START}`, 'i');
const PAGE_TAG = new RegExp([
  /<!--[\s\S]*?(?:-->|$)/.source,
  String.raw`<(script|style|textarea|title)\b${TAG_END}[\s\S]*?(?:<\/\1\s*>|$)`,
  `(<c-visual(?=[\\s/>])${TAG_END})((?:${SOURCE_START}[\\s\\S]*?<\\/script\\s*>)?[\\s\\S]*?)(<\\/c-visual\\s*>|$)`,
  /<\/?[a-z][\w-]*/.source + TAG_END,
].join('|'), 'gi');

export function mapPageVisuals(html: string, visit: (part: PageVisual) => string, outside = (html: string) => html): string {
  const parts = [];
  let end = 0;
  for (const m of html.matchAll(PAGE_TAG)) {
    const [whole, , open, body, close] = m;
    if (!open) continue;
    parts.push(outside(html.slice(end, m.index)), visit({ open, body, close, offset: m.index }));
    end = m.index + whole.length;
  }
  parts.push(outside(html.slice(end)));
  return parts.join('');
}

/** The authored source and its offset in the body, including in a page that supplies its own wrapper. */
export function pageVisualSource(body: string): { markup: string; offset: number; wrapped: boolean } {
  const open = SOURCE_OPEN.exec(body);
  if (!open) return { markup: body, offset: 0, wrapped: false };
  const source = body.slice(open[0].length);
  const close = /<\/script\s*>/i.exec(source);
  return { markup: source.slice(0, close?.index).replace(/<\\(\/script|!--)/gi, '<$1'), offset: open[0].length, wrapped: true };
}

/** Preserve component markup as text so the browser does not read its tags as HTML. */
export function wrapVisuals(html: string): string {
  return mapPageVisuals(html, ({ open, body, close }) => {
    if (pageVisualSource(body).wrapped) return open + body + close;
    return `${open}<script type="text/x-visual">${body.replace(/<(\/script|!--)/gi, '<\\$1')}</script>${close}`;
  });
}

/** Blank the visual markup for the HTML checks, keeping offsets and line breaks. */
export function blankVisuals(html: string): string {
  return mapPageVisuals(html, ({ open, body, close }) => open + body.replace(/[^\r\n]/g, ' ') + close);
}
