/**
 * Robustly extract and parse JSON returned by ChatGPT / Gemini Web even when
 * wrapped with prose, markdown fences, BOM, or trailing commas.
 */
export function parseLenientAiJson<T = unknown>(rawInput: string): T {
  const text = rawInput.replace(/^\uFEFF/, "").trim();
  if (!text) {
    throw new SyntaxError("Nội dung JSON đang trống.");
  }

  const candidates: string[] = [];

  // 1. Extract fenced ```json ... ``` blocks first (if any)
  const fenceMatches = Array.from(
    text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi),
    (m) => m[1]?.trim(),
  ).filter((s): s is string => Boolean(s));
  candidates.push(...fenceMatches);

  // 2. Full trimmed text
  candidates.push(text);

  // 3. Slice from first '{' or '[' to matching last '}' or ']'
  const firstObj = text.indexOf("{");
  const lastObj = text.lastIndexOf("}");
  if (firstObj !== -1 && lastObj > firstObj) {
    candidates.push(text.slice(firstObj, lastObj + 1));
  }
  const firstArr = text.indexOf("[");
  const lastArr = text.lastIndexOf("]");
  if (firstArr !== -1 && lastArr > firstArr) {
    candidates.push(text.slice(firstArr, lastArr + 1));
  }

  const sanitizeTrailingCommas = (s: string) =>
    s
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/[\u201C\u201D]/g, '"')
      .trim();

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as T;
    } catch (err) {
      lastError = err;
    }
    try {
      return JSON.parse(sanitizeTrailingCommas(candidate)) as T;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new SyntaxError("Không thể phân tích JSON.");
}
