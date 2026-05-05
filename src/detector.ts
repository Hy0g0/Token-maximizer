import { getConfig } from "./config.js";
import { withRetry } from "./retry.js";

export interface DetectResult {
  language: string;
  confidence: number;
}

export async function detectLanguage(text: string): Promise<DetectResult> {
  const config = getConfig();

  return withRetry(
    async () => {
      const resp = await fetch(`${config.libreTranslateUrl}/detect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: text }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!resp.ok) {
        throw new Error(
          `Language detection failed (HTTP ${resp.status}): ${await resp.text()}`,
        );
      }

      const results = (await resp.json()) as Array<{
        language: string;
        confidence: number;
      }>;

      if (results.length === 0) {
        return { language: "en", confidence: 0 };
      }

      return {
        language: results[0].language,
        confidence: results[0].confidence,
      };
    },
    { attempts: 2 },
  );
}
