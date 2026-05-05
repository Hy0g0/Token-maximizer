import type { Translator } from "../types.js";
import { getConfig } from "../config.js";
import { withRetry } from "../retry.js";

const LANG_CODE_MAP: Record<string, string> = {
  zh: "zh-Hans",
};

function mapLangCode(code: string): string {
  return LANG_CODE_MAP[code] ?? code;
}

export function createLibreTranslator(): Translator {
  const config = getConfig();

  return {
    name: "libretranslate",

    async translate(
      text: string,
      from: string,
      to: string,
    ): Promise<string> {
      return withRetry(
        async () => {
          const resp = await fetch(`${config.libreTranslateUrl}/translate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              q: text,
              source: mapLangCode(from),
              target: mapLangCode(to),
              format: "text",
            }),
            signal: AbortSignal.timeout(30_000),
          });

          if (!resp.ok) {
            throw new Error(
              `LibreTranslate failed (HTTP ${resp.status}): ${await resp.text()}`,
            );
          }

          const data = (await resp.json()) as { translatedText: string };
          return data.translatedText.trim();
        },
        { attempts: 2 },
      );
    },
  };
}
