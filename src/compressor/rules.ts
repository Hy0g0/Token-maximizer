import type { Compressor, CompressResult } from "./index.js";

interface Rule {
  label: string;
  pattern: RegExp;
  replacement: string;
}

const LEADING_FILLER: Rule[] = [
  { label: "could you please", pattern: /^could you please\s+/i, replacement: "" },
  { label: "can you please", pattern: /^can you please\s+/i, replacement: "" },
  { label: "please", pattern: /^please\s+/i, replacement: "" },
  { label: "I would like you to", pattern: /^I would like you to\s+/i, replacement: "" },
  { label: "I'd like you to", pattern: /^I'?d like you to\s+/i, replacement: "" },
  { label: "I want you to", pattern: /^I want you to\s+/i, replacement: "" },
  { label: "I need you to", pattern: /^I need you to\s+/i, replacement: "" },
  { label: "I was wondering if you could", pattern: /^I was wondering if you could\s+/i, replacement: "" },
  { label: "I was wondering if", pattern: /^I was wondering if\s+/i, replacement: "" },
];

const INLINE_FILLER: Rule[] = [
  { label: "I think that", pattern: /\bI think that\s+/gi, replacement: "" },
  { label: "I believe that", pattern: /\bI believe that\s+/gi, replacement: "" },
  { label: "it would be great if", pattern: /\bit would be great if\s+/gi, replacement: "" },
  { label: "as you can see", pattern: /\bas you can see,?\s*/gi, replacement: "" },
  { label: "as mentioned earlier", pattern: /\bas mentioned earlier,?\s*/gi, replacement: "" },
  { label: "it is worth noting that", pattern: /\bit is worth noting that\s+/gi, replacement: "" },
  { label: "it should be noted that", pattern: /\bit should be noted that\s+/gi, replacement: "" },
  { label: "in my opinion", pattern: /\bin my opinion,?\s*/gi, replacement: "" },
];

const VERBOSE_TO_CONCISE: Rule[] = [
  { label: "in order to -> to", pattern: /\bin order to\b/gi, replacement: "to" },
  { label: "due to the fact that -> because", pattern: /\bdue to the fact that\b/gi, replacement: "because" },
  { label: "at this point in time -> now", pattern: /\bat this point in time\b/gi, replacement: "now" },
  { label: "in the event that -> if", pattern: /\bin the event that\b/gi, replacement: "if" },
  { label: "for the purpose of -> to", pattern: /\bfor the purpose of\b/gi, replacement: "to" },
  { label: "on a daily basis -> daily", pattern: /\bon a daily basis\b/gi, replacement: "daily" },
  { label: "a large number of -> many", pattern: /\ba large number of\b/gi, replacement: "many" },
  { label: "a small number of -> few", pattern: /\ba small number of\b/gi, replacement: "few" },
  { label: "in spite of the fact that -> although", pattern: /\bin spite of the fact that\b/gi, replacement: "although" },
  { label: "has the ability to -> can", pattern: /\bhas the ability to\b/gi, replacement: "can" },
  { label: "is able to -> can", pattern: /\bis able to\b/gi, replacement: "can" },
  { label: "make use of -> use", pattern: /\bmake use of\b/gi, replacement: "use" },
  { label: "take into consideration -> consider", pattern: /\btake into consideration\b/gi, replacement: "consider" },
  { label: "with regard to -> regarding", pattern: /\bwith regard to\b/gi, replacement: "regarding" },
  { label: "with respect to -> regarding", pattern: /\bwith respect to\b/gi, replacement: "regarding" },
  { label: "on the other hand -> however", pattern: /\bon the other hand,?\s*/gi, replacement: "however, " },
  { label: "as a matter of fact -> in fact", pattern: /\bas a matter of fact,?\s*/gi, replacement: "in fact, " },
];

const REDUNDANT_QUALIFIERS: Rule[] = [
  { label: "very", pattern: /\bvery\s+/gi, replacement: "" },
  { label: "really", pattern: /\breally\s+/gi, replacement: "" },
  { label: "basically", pattern: /\bbasically,?\s*/gi, replacement: "" },
  { label: "actually", pattern: /\bactually,?\s*/gi, replacement: "" },
  { label: "literally", pattern: /\bliterally\s+/gi, replacement: "" },
  { label: "essentially", pattern: /\bessentially,?\s*/gi, replacement: "" },
  { label: "obviously", pattern: /\bobviously,?\s*/gi, replacement: "" },
];

const TRAILING_PLEASANTRIES: Rule[] = [
  { label: "trailing thanks", pattern: /\s*(Thanks!?|Thank you!?|Cheers!?|Best regards\.?|Kind regards\.?|Regards\.?|Much appreciated\.?)\s*$/i, replacement: "" },
  { label: "trailing please", pattern: /\s*Please and thank you\.?\s*$/i, replacement: "" },
  { label: "thanks in advance", pattern: /\s*Thanks in advance\.?\s*$/i, replacement: "" },
];

const ALL_RULES: Rule[][] = [
  LEADING_FILLER,
  INLINE_FILLER,
  VERBOSE_TO_CONCISE,
  REDUNDANT_QUALIFIERS,
  TRAILING_PLEASANTRIES,
];

export function createRulesCompressor(): Compressor {
  return {
    name: "rules",

    async compress(text: string): Promise<CompressResult> {
      let result = text;
      const removals: string[] = [];

      for (const ruleGroup of ALL_RULES) {
        for (const rule of ruleGroup) {
          const before = result;
          result = result.replace(rule.pattern, rule.replacement);
          if (result !== before) {
            removals.push(rule.label);
          }
        }
      }

      // Collapse multiple spaces and trim
      result = result.replace(/\s{2,}/g, " ").trim();

      // Capitalize first letter if stripping lowered it
      if (result.length > 0 && /^[a-z]/.test(result)) {
        result = result[0].toUpperCase() + result.slice(1);
      }

      return { text: result, removals };
    },
  };
}
