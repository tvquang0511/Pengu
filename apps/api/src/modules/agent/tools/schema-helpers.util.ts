import { z } from "zod";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMPTY_PLACEHOLDERS = new Set([
  "",
  "null",
  "undefined",
  "none",
  "default",
  "auto",
  "n/a",
]);

/**
 * Tolerant optional UUID schema for LLM tool arguments.
 * Converts "", "null", "undefined", "default", or malformed placeholders to `undefined`
 * instead of failing validation with "Invalid UUID".
 */
export const optionalUuidSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((val) => {
    if (typeof val !== "string") return undefined;
    const clean = val.trim();
    if (!clean || EMPTY_PLACEHOLDERS.has(clean.toLowerCase())) {
      return undefined;
    }
    return UUID_REGEX.test(clean) ? clean : undefined;
  });

/**
 * Tolerant optional string schema that strips placeholder words.
 */
export function optionalCleanString(maxLen = 500) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .optional()
    .transform((val) => {
      if (typeof val !== "string") return undefined;
      const clean = val.trim();
      if (!clean || EMPTY_PLACEHOLDERS.has(clean.toLowerCase())) {
        return undefined;
      }
      return clean.slice(0, maxLen);
    });
}

/**
 * Tolerant optional UUID array schema for LLM tool arguments.
 */
export const optionalUuidArraySchema = z
  .union([z.array(z.string()), z.null(), z.undefined()])
  .optional()
  .transform((arr) => {
    if (!Array.isArray(arr)) return undefined;
    const valid = arr
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => UUID_REGEX.test(item));
    return valid.length > 0 ? valid : undefined;
  });
