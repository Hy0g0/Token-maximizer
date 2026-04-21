export interface Tokenizer {
  name: string;
  countTokens(text: string): Promise<number>;
}

export interface Translator {
  name: string;
  translate(text: string, from: string, to: string): Promise<string>;
}

export interface Embedder {
  name: string;
  embed(text: string): Promise<number[]>;
}

export interface CorpusEntry {
  category: "coding" | "general" | "creative";
  label: string;
  text: string;
}

export interface DensityResult {
  category: string;
  label: string;
  language: string;
  translatedText: string;
  tokenCounts: Record<string, number>;
  savingsVsEnglish: Record<string, number>;
}

export interface RoundTripResult {
  category: string;
  label: string;
  original: string;
  translated: string;
  roundTripped: string;
  similarity: number;
}

export interface LangRanking {
  category: string;
  rankings: Array<{
    language: string;
    avgSavings: Record<string, number>;
  }>;
}
