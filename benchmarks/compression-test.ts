/**
 * End-to-end compression benchmark.
 * Tests the full pipeline (detect -> translate -> rules -> LLM) on
 * verbose prompts in multiple languages. Measures cumulative savings
 * at each stage and verifies meaning preservation via embeddings.
 */

import { createPipeline } from "../src/pipeline.js";
import { createLibreTranslator } from "../src/translators/libretranslate.js";
import { createOllamaEmbedder } from "../src/embeddings/ollama.js";
import { cosineSimilarity } from "../src/similarity.js";
import { printTable, writeResults } from "../src/output.js";

// Intentionally verbose, filler-heavy English prompts
const ENGLISH_PROMPTS = [
  "Could you please refactor the following function by extracting the validation logic into a separate helper method? I would like you to ensure the extracted method is reusable and has proper error handling. Thanks in advance!",
  "I was wondering if you could explain how to fix a race condition in my Node.js application. Basically, two concurrent requests are reading and writing to the same database row. I think that this is really causing issues in production. Thank you!",
  "Please design a RESTful API for a task management application. It would be great if it could support creating, reading, updating, and deleting tasks. I believe that each task should have a title, description, status, and priority. In order to make it complete, please also add pagination. Cheers!",
  "I need you to write comprehensive unit tests for a shopping cart module. Actually, the module supports adding items, removing items, and applying discount codes. I was wondering if you could also cover edge cases like empty cart, duplicate items, and expired discount codes. Thanks!",
  "Could you please explain quantum computing to someone with a basic understanding of classical computing? I would like you to cover qubits, superposition, entanglement, and quantum gates. It would be great if you could use analogies where possible. Thank you very much!",
];

const SOURCE_LANGUAGES: Record<string, string[]> = {
  fr: [
    "Pourriez-vous s'il vous plaît refactoriser la fonction suivante en extrayant la logique de validation dans une méthode d'aide séparée ? Je voudrais que vous vous assuriez que la méthode extraite est réutilisable et a une gestion d'erreur appropriée. Merci d'avance !",
    "Je me demandais si vous pourriez m'expliquer comment corriger une condition de course dans mon application Node.js. En fait, deux requêtes concurrentes lisent et écrivent dans la même ligne de base de données. Je pense que cela cause vraiment des problèmes en production. Merci !",
    "Veuillez concevoir une API RESTful pour une application de gestion de tâches. Ce serait formidable si elle pouvait prendre en charge la création, la lecture, la mise à jour et la suppression de tâches. Je crois que chaque tâche devrait avoir un titre, une description, un statut et une priorité. Merci !",
  ],
  de: [
    "Könnten Sie bitte die folgende Funktion umstrukturieren, indem Sie die Validierungslogik in eine separate Hilfsmethode extrahieren? Ich möchte, dass Sie sicherstellen, dass die extrahierte Methode wiederverwendbar ist und eine ordnungsgemäße Fehlerbehandlung hat. Vielen Dank im Voraus!",
    "Ich habe mich gefragt, ob Sie mir erklären könnten, wie man eine Race Condition in meiner Node.js-Anwendung behebt. Im Grunde lesen und schreiben zwei gleichzeitige Anfragen in dieselbe Datenbankzeile. Ich denke, das verursacht wirklich Probleme in der Produktion. Danke!",
    "Bitte entwerfen Sie eine RESTful-API für eine Aufgabenverwaltungsanwendung. Es wäre großartig, wenn sie das Erstellen, Lesen, Aktualisieren und Löschen von Aufgaben unterstützen könnte. Ich glaube, dass jede Aufgabe einen Titel, eine Beschreibung, einen Status und eine Priorität haben sollte. Danke!",
  ],
  ru: [
    "Не могли бы вы, пожалуйста, провести рефакторинг следующей функции, извлекая логику валидации в отдельный вспомогательный метод? Я бы хотел, чтобы вы убедились, что извлечённый метод является переиспользуемым и имеет правильную обработку ошибок. Заранее спасибо!",
    "Мне было интересно, не могли бы вы объяснить, как исправить состояние гонки в моём приложении на Node.js. По сути, два одновременных запроса читают и записывают в одну и ту же строку базы данных. Я думаю, что это действительно вызывает проблемы в продакшене. Спасибо!",
    "Пожалуйста, спроектируйте RESTful API для приложения управления задачами. Было бы замечательно, если бы оно поддерживало создание, чтение, обновление и удаление задач. Я считаю, что каждая задача должна иметь название, описание, статус и приоритет. Спасибо!",
  ],
  es: [
    "¿Podrías por favor refactorizar la siguiente función extrayendo la lógica de validación en un método auxiliar separado? Me gustaría que te aseguraras de que el método extraído sea reutilizable y tenga un manejo de errores adecuado. ¡Gracias de antemano!",
    "Me preguntaba si podrías explicarme cómo solucionar una condición de carrera en mi aplicación de Node.js. Básicamente, dos solicitudes concurrentes están leyendo y escribiendo en la misma fila de la base de datos. Creo que esto realmente está causando problemas en producción. ¡Gracias!",
    "Por favor, diseña una API RESTful para una aplicación de gestión de tareas. Sería genial si pudiera admitir la creación, lectura, actualización y eliminación de tareas. Creo que cada tarea debería tener un título, descripción, estado y prioridad. ¡Gracias!",
  ],
};

interface BenchResult {
  sourceLang: string;
  promptIdx: number;
  stages: Array<{ name: string; tokens: number }>;
  totalSavings: number;
  similarity: number;
  rulesApplied: string[];
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════════════╗");
  console.log("║       COMPRESSION BENCHMARK: Full Pipeline Test               ║");
  console.log("╚══════════════════════════════════════════════════════════════════╝\n");

  const pipeline = createPipeline();
  const embedder = createOllamaEmbedder();
  const tokKey = "tiktoken/o200k_base";

  const results: BenchResult[] = [];

  // Test English prompts (rules + LLM compression, no translation)
  console.log("--- English prompts (compression only) ---\n");
  for (let i = 0; i < ENGLISH_PROMPTS.length; i++) {
    const prompt = ENGLISH_PROMPTS[i];
    console.log(`[EN #${i + 1}] "${prompt.slice(0, 50)}..."`);

    const result = await pipeline.optimize(prompt, { skipConcise: true });

    const [origEmbed, finalEmbed] = await Promise.all([
      embedder.embed(prompt),
      embedder.embed(result.final),
    ]);
    const similarity = cosineSimilarity(origEmbed, finalEmbed);

    const stages = result.stages.map((s) => ({
      name: s.name,
      tokens: s.tokenCounts[tokKey],
    }));
    const saving = result.totalSavings[tokKey];

    console.log(`  Stages: ${stages.map((s) => `${s.name}=${s.tokens}`).join(" → ")}`);
    console.log(`  Savings: ${saving}% | Similarity: ${(similarity * 100).toFixed(1)}%`);
    if (result.rulesApplied.length > 0) {
      console.log(`  Rules: ${result.rulesApplied.join(", ")}`);
    }

    results.push({
      sourceLang: "en",
      promptIdx: i,
      stages,
      totalSavings: saving,
      similarity,
      rulesApplied: result.rulesApplied,
    });
  }

  // Test foreign-language prompts (translation + compression)
  for (const [lang, prompts] of Object.entries(SOURCE_LANGUAGES)) {
    console.log(`\n--- ${lang.toUpperCase()} prompts (translation + compression) ---\n`);

    for (let i = 0; i < prompts.length; i++) {
      const prompt = prompts[i];
      console.log(`[${lang.toUpperCase()} #${i + 1}] "${prompt.slice(0, 50)}..."`);

      const result = await pipeline.optimize(prompt, { skipConcise: true });

      const [origEmbed, finalEmbed] = await Promise.all([
        embedder.embed(prompt),
        embedder.embed(result.final),
      ]);
      const similarity = cosineSimilarity(origEmbed, finalEmbed);

      const stages = result.stages.map((s) => ({
        name: s.name,
        tokens: s.tokenCounts[tokKey],
      }));
      const saving = result.totalSavings[tokKey];

      console.log(`  Stages: ${stages.map((s) => `${s.name}=${s.tokens}`).join(" → ")}`);
      console.log(`  Savings: ${saving}% | Similarity: ${(similarity * 100).toFixed(1)}%`);

      results.push({
        sourceLang: lang,
        promptIdx: i,
        stages,
        totalSavings: saving,
        similarity,
        rulesApplied: result.rulesApplied,
      });
    }
  }

  // Summary tables
  console.log("\n\n" + "=".repeat(75));
  console.log("RESULTS BY LANGUAGE");
  console.log("=".repeat(75) + "\n");

  const byLang = new Map<string, BenchResult[]>();
  for (const r of results) {
    const arr = byLang.get(r.sourceLang) ?? [];
    arr.push(r);
    byLang.set(r.sourceLang, arr);
  }

  const summaryHeaders = ["Source Lang", "Prompts", "Avg Savings (o200k)", "Avg Similarity", "Min Similarity"];
  const summaryRows: string[][] = [];

  for (const [lang, langResults] of byLang) {
    const avgSavings = Math.round(
      langResults.reduce((s, r) => s + r.totalSavings, 0) / langResults.length,
    );
    const avgSim = +(
      (langResults.reduce((s, r) => s + r.similarity, 0) / langResults.length) * 100
    ).toFixed(1);
    const minSim = +(Math.min(...langResults.map((r) => r.similarity)) * 100).toFixed(1);

    summaryRows.push([
      lang.toUpperCase(),
      String(langResults.length),
      `${avgSavings}%`,
      `${avgSim}%`,
      `${minSim}%`,
    ]);
  }

  printTable(summaryHeaders, summaryRows);

  // Per-stage breakdown for all prompts
  console.log("\n--- Per-Prompt Detail ---\n");

  const allStageNames = [...new Set(results.flatMap((r) => r.stages.map((s) => s.name)))];
  const detailHeaders = ["Lang", "#", ...allStageNames, "Savings", "Sim"];
  const detailRows = results.map((r) => {
    const stageMap = new Map(r.stages.map((s) => [s.name, s.tokens]));
    return [
      r.sourceLang.toUpperCase(),
      String(r.promptIdx + 1),
      ...allStageNames.map((n) => stageMap.has(n) ? String(stageMap.get(n)) : "–"),
      `${r.totalSavings}%`,
      `${(r.similarity * 100).toFixed(1)}%`,
    ];
  });

  printTable(detailHeaders, detailRows);

  // Overall
  const overallSavings = Math.round(
    results.reduce((s, r) => s + r.totalSavings, 0) / results.length,
  );
  const overallSim = +(
    (results.reduce((s, r) => s + r.similarity, 0) / results.length) * 100
  ).toFixed(1);

  console.log(`\nOverall average savings: ${overallSavings}% (o200k_base)`);
  console.log(`Overall average similarity: ${overallSim}%`);

  writeResults("compression-test.json", {
    results,
    summary: {
      byLanguage: Object.fromEntries(
        [...byLang].map(([lang, lr]) => [
          lang,
          {
            avgSavings: Math.round(lr.reduce((s, r) => s + r.totalSavings, 0) / lr.length),
            avgSimilarity: +(
              (lr.reduce((s, r) => s + r.similarity, 0) / lr.length) * 100
            ).toFixed(1),
          },
        ]),
      ),
      overall: { avgSavings: overallSavings, avgSimilarity: overallSim },
    },
  });
}

main().catch((err) => {
  console.error("Compression test failed:", err);
  process.exit(1);
});
