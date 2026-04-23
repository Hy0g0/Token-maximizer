import type { Compressor, CompressResult } from "./index.js";
import { getConfig } from "../config.js";
import { ollamaChat } from "../ollama-chat.js";

const SYSTEM_PROMPT = `You are a text abbreviator. Convert the input into the shortest possible shorthand that an LLM can still understand.

RULES:
1. Remove vowels from common words (understand → undrstnd, function → fnctn, application → applctn)
2. Use common abbreviations (with → w/, without → w/o, between → btwn, through → thru, because → bc)
3. Drop articles (a, an, the) when meaning is preserved
4. Use symbols where clear (and → &, at → @, number → #)
5. Keep technical terms, code, names, and numbers intact
6. Keep enough consonants that each word is recognizable
7. Do NOT change the meaning or remove any information
8. Output ONLY the abbreviated text, nothing else

EXAMPLES:
Input: "Refactor the following function by extracting the validation logic"
Output: "Rfctr fllwng fnctn by extrcting valdtn logic"

Input: "I have a race condition in my application"
Output: "hv race cndtn in my app"

Input: "Design a RESTful API with pagination and filtering"
Output: "Dsgn RESTful API w/ pagntn & filtrng"`;

export function createShorthandCompressor(model?: string): Compressor {
  const config = getConfig();
  const resolvedModel = model ?? config.ollamaModel;

  return {
    name: `shorthand/${resolvedModel}`,

    async compress(text: string): Promise<CompressResult> {
      const result = await ollamaChat(
        [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
        { model: resolvedModel },
      );

      return { text: result, removals: ["shorthand"] };
    },
  };
}
