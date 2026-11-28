// Word counts of the guide visual_guide sends, per target and pattern (docs/page-guide-plan.md: keep the page target in budget).
const { assembleGuide, guideReader, GUIDE_PATTERNS } = await import('../src/guide.ts');
const { guideDir } = await import('../src/paths.ts');
const read = guideReader([guideDir]);
const words = (s) => s.split(/\s+/).filter(Boolean).length;
for (const target of ['reply', 'page']) {
  const row = [];
  for (const pattern of [undefined, ...GUIDE_PATTERNS]) {
    const { text } = await assembleGuide({ task: 'x', target, pattern }, new Set(), read);
    row.push(`${pattern ?? 'none'} ${words(text)}`);
  }
  console.log(target.padEnd(6), row.join(' · '));
}
