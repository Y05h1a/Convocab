import { z } from "zod";

export const registers = ["casual", "neutral", "formal"] as const;
export const domains = ["everyday", "academic", "business", "travel"] as const;
export const usageNames: Record<string, string> = {
  casual: "Casual",
  neutral: "Neutral",
  formal: "Formal",
  everyday: "Everyday conversation",
  academic: "Academic",
  business: "Business",
  travel: "Travel",
};
const registerSchema = z
  .array(z.enum(registers))
  .max(registers.length)
  .refine(
    (values) => new Set(values).size === values.length,
    "Choose each speech style once.",
  );
const domainSchema = z
  .array(z.enum(domains))
  .max(domains.length)
  .refine(
    (values) => new Set(values).size === values.length,
    "Choose each topic once.",
  );
export const usageShape = { registers: registerSchema, domains: domainSchema };
export type VocabularyUsage = {
  registers?: (typeof registers)[number][];
  domains?: (typeof domains)[number][];
};
// Missing or uncertain labels must not prevent an otherwise usable translation.
export const suggestedUsageShape = {
  registers: registerSchema.catch([]),
  domains: domainSchema.catch([]),
};
export function usageText(word: VocabularyUsage) {
  return [...(word.registers || []), ...(word.domains || [])]
    .map((key) => usageNames[key])
    .join(" · ");
}

