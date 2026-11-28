/** The same answer data goes with a question set or a page. A page carries its choice titles for export. */
export type Answer<Choice = string> = {
  choices: Choice[];
  other: string | null;
  remarks: Record<string, string>;
};

type AnswerChoice = { key?: string; title: string };

export type PageAnswer = { key: string; question: string } & (
  | (Answer<Required<AnswerChoice>> & { text?: never })
  | { text: string }
);

/** Only selected choices contribute remarks, in choice order. */
export function answerRemarks(choices: string[], input: Record<string, string> = {}): Record<string, string> {
  return Object.fromEntries(choices.flatMap((key) => {
    const remark = Object.hasOwn(input, key) ? input[key].trim() : '';
    return remark ? [[key, remark]] : [];
  }));
}

/** The message lines an agent receives for either a page answer or a question-set answer. */
export function formatAnswer(key: string, question: string, answer: Answer<AnswerChoice>, changed = false): string {
  const quote = (text: string) => text.replace(/\r\n?/g, '\n').trim().replace(/\n/g, '\n  ');
  const parts = answer.choices.map((choice) => choice.key ? `${choice.title} (choice key "${choice.key}")` : choice.title);
  if (answer.other) parts.push(`Other: “${quote(answer.other)}”`);
  const lines = [`- ${key}${changed ? ' (changed)' : ''}: ${question || key}`, `  Answer: ${parts.join('; ') || 'no choice'}`];
  for (const choice of answer.choices) {
    const key = choice.key ?? choice.title;
    const remark = Object.hasOwn(answer.remarks, key) ? quote(answer.remarks[key]) : '';
    if (remark) lines.push(`  Remark on ${choice.title}: “${remark}”`);
  }
  return lines.join('\n');
}
