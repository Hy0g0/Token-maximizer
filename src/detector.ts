import { getConfig } from "./config.js";

export interface DetectResult {
  language: string;
  confidence: number;
}

export async function detectLanguage(text: string): Promise<DetectResult> {
  const config = getConfig();

  const resp = await fetch(`${config.libreTranslateUrl}/detect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: text }),
  });

  if (!resp.ok) {
    throw new Error(
      `Language detection failed (${resp.status}): ${await resp.text()}`,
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
}
