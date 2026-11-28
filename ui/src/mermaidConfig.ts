import type { MermaidConfig } from 'mermaid';

/** The node classes Mermaid sources can use for colour; the guide names them (`guide/page.md`). */
export const MERMAID_CLASSES = ['ok', 'bad', 'warn', 'accent', 'hue0', 'hue1', 'hue2', 'hue3', 'hue4', 'hue5'] as const;
export type MermaidClass = (typeof MERMAID_CLASSES)[number];

/** The app's Mermaid theme. Embed resolved token values so the SVG carries its own styles. */
export function buildMermaidConfig(root = document.documentElement): MermaidConfig {
  const css = getComputedStyle(root);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const fontFamily = v('--font');
  const canvas = v('--canvas');
  const raised = v('--raised');
  const group = v('--diagram-group');
  const border = v('--diagram-border');
  const text = v('--text');
  const secondary = v('--text-2');
  const wire = v('--text-3');
  const tint = (color: string) => `color-mix(in srgb, ${color} 13%, ${raised})`;
  // Series colours for charts (pie slices, xychart bars and lines): the repo identity hues, which tell things
  // apart without meaning good or bad.
  const series = ['--id-3-fg', '--id-2-fg', '--id-4-fg', '--id-5-fg', '--id-0-fg', '--id-1-fg'].map(v);
  const themeVariables = {
    ...Object.fromEntries(series.map((c, i) => [`pie${i + 1}`, c])),
    pieTitleTextSize: '15px',
    pieTitleTextColor: text,
    pieSectionTextColor: v('--id-on'),
    pieSectionTextSize: '12.5px',
    pieLegendTextColor: secondary,
    pieLegendTextSize: '13.5px',
    pieStrokeColor: canvas,
    pieStrokeWidth: '2px',
    pieOuterStrokeWidth: '0px',
    pieOpacity: '1',
    xyChart: {
      backgroundColor: canvas,
      titleColor: text,
      legendTextColor: secondary,
      xAxisLabelColor: secondary,
      xAxisTitleColor: secondary,
      xAxisTickColor: wire,
      xAxisLineColor: wire,
      yAxisLabelColor: secondary,
      yAxisTitleColor: secondary,
      yAxisTickColor: wire,
      yAxisLineColor: wire,
      plotColorPalette: series.join(', '),
    },
    quadrant1Fill: v('--sunken'),
    quadrant2Fill: v('--sunken'),
    quadrant3Fill: v('--sunken'),
    quadrant4Fill: v('--sunken'),
    quadrant1TextFill: secondary,
    quadrant2TextFill: secondary,
    quadrant3TextFill: secondary,
    quadrant4TextFill: secondary,
    quadrantPointFill: series[0],
    quadrantPointTextFill: text,
    quadrantXAxisTextFill: secondary,
    quadrantYAxisTextFill: secondary,
    quadrantInternalBorderStrokeFill: v('--line'),
    quadrantExternalBorderStrokeFill: wire,
    quadrantTitleFill: text,
    darkMode: css.colorScheme === 'dark',
    background: canvas,
    fontFamily,
    fontSize: '13.5px',
    textColor: text,
    titleColor: text,
    lineColor: wire,
    arrowheadColor: wire,
    primaryColor: raised,
    primaryTextColor: text,
    primaryBorderColor: border,
    secondaryColor: v('--fill'),
    secondaryTextColor: text,
    secondaryBorderColor: border,
    tertiaryColor: v('--sunken'),
    tertiaryTextColor: text,
    tertiaryBorderColor: v('--line'),
    mainBkg: raised,
    nodeBorder: border,
    nodeTextColor: text,
    clusterBkg: group,
    clusterBorder: border,
    compositeTitleBackground: group,
    compositeBackground: group,
    altBackground: group,
    stateBorder: border,
    stateLabelColor: text,
    transitionLabelColor: secondary,
    classText: text,
    rowOdd: raised,
    rowEven: raised,
    edgeLabelBackground: canvas,
    noteBkgColor: v('--fill'),
    noteTextColor: text,
    noteBorderColor: border,
    actorBkg: raised,
    actorBorder: border,
    actorTextColor: text,
    actorLineColor: wire,
    signalColor: wire,
    signalTextColor: text,
    labelBoxBkgColor: group,
    labelBoxBorderColor: border,
    labelTextColor: text,
    loopTextColor: secondary,
    activationBkgColor: v('--fill'),
    activationBorderColor: border,
    rectBkgColor: group,
    sequenceNumberColor: canvas,
    sectionBkgColor: group,
    sectionBkgColor2: group,
    altSectionBkgColor: group,
    excludeBkgColor: v('--fill'),
    gridColor: v('--line'),
    taskBorderColor: border,
    taskTextClickableColor: v('--accent-text'),
    activeTaskBkgColor: tint(v('--running')),
    activeTaskBorderColor: v('--running'),
    doneTaskBkgColor: tint(v('--done')),
    doneTaskBorderColor: v('--done'),
    critBkgColor: tint(v('--failed')),
    critBorderColor: v('--failed'),
    todayLineColor: wire,
    vertLineColor: secondary,
  };

  // Colour classes agents put on nodes (`A:::bad`, `class a,b accent`): tones with meaning and the identity hues,
  // tinted fills with a matching border, so a diagram keeps working in both themes. MERMAID_CLASSES lists them.
  const tones: Record<string, string> = { ok: '--done', bad: '--failed', warn: '--waiting', accent: '--accent' };
  const fill = (name: MermaidClass): [string, string] => {
    const hue = /^hue(\d)$/.exec(name)?.[1];
    return hue ? [v(`--id-${hue}-bg`), v(`--id-${hue}-fg`)] : [tint(v(tones[name])), v(tones[name])];
  };
  const classCSS = MERMAID_CLASSES.map((name) => [name, fill(name)] as const).map(([name, [fill, stroke]]) => `
    .node.${name} > :is(rect, polygon, circle, ellipse, path, .outer-path path),
    .node.${name} > g > :is(rect, polygon, circle, ellipse, path),
    .statediagram-state.${name} > rect { fill: ${fill} !important; stroke: ${stroke} !important; }`).join('');

  // These selectors follow Mermaid's SVG output. See docs/mockups/mermaid-styles.html when upgrading Mermaid.
  const themeCSS = `${classCSS}
    /* Keep other shapes, including pills and decisions, as drawn by Mermaid. */
    .node > rect.basic.label-container:not([rx]),
    .node > rect.basic.label-container[rx="0"],
    .statediagram-state > rect.basic,
    rect.actor, rect.note {
      rx: 9px;
      ry: 9px;
    }
    .cluster > rect:not(.inner), .statediagram-cluster > g > rect.outer {
      stroke: none;
      rx: 10px;
      ry: 10px;
    }
    .statediagram-cluster > rect.inner { stroke: none; }
    .cluster-label :is(text, .nodeLabel) {
      color: ${secondary};
      fill: ${secondary};
      font-weight: 600;
    }

    /* SVG and HTML labels both get a quiet backing just where the text crosses the wire. */
    g.edgeLabel, .edgeLabel p { background: transparent; }
    .edgeLabel .labelBkg, .edgeLabel .label span { background: ${canvas}; }
    .edgeLabel .labelBkg, .edgeLabel .label rect { opacity: 1; }
    .edgeLabel .label rect { fill: ${canvas}; rx: 3px; ry: 3px; }
    .edgeLabel :is(.label, span.edgeLabel, text),
    .edgeTerminals {
      color: ${secondary};
      fill: ${secondary};
      font-size: 12.5px;
    }
    .edge-thickness-normal:is(.flowchart-link, .transition, .relation):not(
      .edge-thickness-thick, .edge-thickness-invisible
    ) { stroke-width: 1.15px; }

    /* Scale only directional arrowheads, around the tip so it still meets the node or lifeline. */
    marker[id$="-pointEnd"] > .arrowMarkerPath, marker[id$="-arrowhead"] > path {
      transform: scale(.75);
      transform-origin: 10px 5px;
    }
    marker[id$="-pointStart"] > .arrowMarkerPath {
      transform: scale(.75);
      transform-origin: 0 5px;
    }
    marker[id$="-barbEnd"] > path {
      transform: scale(.75);
      transform-origin: 19px 7px;
    }
    marker[id$="-filled-head"] > path {
      fill: ${wire};
      stroke: ${wire};
      transform: scale(.75);
      transform-origin: 18px 7px;
    }

    /* Class and ER boxes use paths for their outlines and compartment rules. */
    .node > :is(.outer-path, .divider) > path { stroke-linejoin: round; }
    .node > .outer-path > g > path[fill]:not([fill="none"]):is(.statediagram *) {
      fill: ${wire};
    }
    .node :is(.label-group, .label.name), .statediagram-state > .label {
      font-weight: 600;
    }

    .actor-line { stroke-width: 1px; opacity: .45; }
    .messageLine0, .messageLine1 { stroke-width: 1.2px; }
    .loopLine { stroke-width: 1px; }
    .labelText, .sectionTitle, .loopText { font-weight: 600; }
    rect.rect { rx: 10px; ry: 10px; }

    .grid .tick text { fill: ${secondary}; font-size: 11.5px; }
    .grid .tick line { stroke: ${v('--line')}; }
    .task { stroke-width: 1px; }
    rect.task:not(.milestone) { rx: 5px; ry: 5px; }
    rect.section { opacity: .65; }
    rect.section:is(.section1, .section3) { opacity: .35; }
    .today { stroke-width: 1px; }

    :is(.flowchartTitleText, .statediagramTitleText, .titleText, .pieTitleText) {
      font-size: 15px;
      font-weight: 600;
    }
    .chart-title text { font-weight: 600; }
  `;

  return {
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily,
    themeVariables,
    themeCSS,
    sequence: {
      actorFontFamily: fontFamily,
      actorFontSize: 15,
      actorFontWeight: 600,
      messageFontFamily: fontFamily,
      messageFontSize: 13.5,
      noteFontFamily: fontFamily,
      noteFontSize: 12.5,
    },
    gantt: { fontSize: 12.5, sectionFontSize: 12.5 },
    xyChart: {
      titleFontSize: 15,
      legendFontSize: 13.5,
      xAxis: { labelFontSize: 12.5, titleFontSize: 13.5 },
      yAxis: { labelFontSize: 12.5, titleFontSize: 13.5 },
    },
  };
}
