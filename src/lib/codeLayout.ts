/**
 * Diagrams and aligned plain-text columns depend on the original spacing.
 * Code and ordinary prose/output can wrap visually without changing the source.
 */
export function shouldWrapSample(code: string, language?: string) {
  if (language && !["text", "plaintext"].includes(language.toLowerCase())) return true;
  const lines = code.split("\n");
  if (lines.length < 2) return true;
  // Box drawing, arrow trees, and repeated wide gaps between visible columns.
  if (/[\u2500-\u257f]/u.test(code)) return false;
  return lines.filter((line) => /\S {3,}\S/.test(line)).length < 2;
}
