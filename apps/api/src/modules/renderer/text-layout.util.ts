export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Balanced Vietnamese text wrapping:
 * Computes the minimal number of lines needed for `maxCharsPerLine`,
 * then distributes words evenly across those lines to avoid orphan words.
 */
export function wrapVietnameseText(
  text: string,
  maxCharsPerLine: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const greedyLines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      greedyLines.push(current);
      current = word;
    }
  }
  if (current) {
    greedyLines.push(current);
  }

  if (greedyLines.length <= 1) {
    return greedyLines;
  }

  // Re-wrap with a balanced target width so lines look visually even
  const totalLen = words.join(" ").length;
  const targetLines = greedyLines.length;
  const balancedTarget = Math.min(
    maxCharsPerLine,
    Math.max(12, Math.ceil(totalLen / targetLines) + 2),
  );

  const balanced: string[] = [];
  let line = "";
  for (const word of words) {
    if (!line) {
      line = word;
    } else if (
      line.length + 1 + word.length <= balancedTarget ||
      balanced.length === targetLines - 1
    ) {
      line += ` ${word}`;
    } else {
      balanced.push(line);
      line = word;
    }
  }
  if (line) {
    balanced.push(line);
  }

  // Fallback to greedy if balanced overflowed maxCharsPerLine significantly
  if (balanced.some((l) => l.length > maxCharsPerLine + 4)) {
    return greedyLines;
  }
  return balanced;
}
