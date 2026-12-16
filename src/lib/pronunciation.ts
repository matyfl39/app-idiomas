import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { LANGUAGES, type LanguageCode, type Level } from "./languages";
import { MODELS, type ModelChoice } from "./settings";
import { TutorError, type ChatEntry } from "./tutor";

const ReportSchema = z.object({
  /** 0-100: how easy the student was to understand, estimated from recognition clues. */
  clarity_score: z.number(),
  summary_es: z.string(),
  strengths_es: z.array(z.string()),
  words: z.array(
    z.object({
      word: z.string(),
      heard_as: z.string(),
      problem_es: z.string(),
      how_to_say_es: z.string(),
      practice_sentence: z.string(),
    }),
  ),
  sounds_to_practice_es: z.array(z.string()),
});

export type PronunciationReport = z.infer<typeof ReportSchema>;

export function spokenEntries(entries: ChatEntry[]): ChatEntry[] {
  return entries.filter((e) => e.role === "user" && e.mode === "voice");
}

function describeTurns(entries: ChatEntry[]): string {
  const lines: string[] = [];
  let n = 0;
  for (const e of entries) {
    if (e.role === "tutor") {
      lines.push(`Tutor said: ${e.text}`);
      continue;
    }
    if (e.mode !== "voice") continue;
    n++;
    const m = e.speech;
    lines.push(`Student turn ${n}:`);
    lines.push(`  recognizer heard: ${m?.heard ?? e.text}`);
    if (m && m.heard !== e.text) lines.push(`  student then edited it to: ${e.text}`);
    if (m?.confidence != null) lines.push(`  recognizer confidence: ${Math.round(m.confidence * 100)}%`);
    if (m?.unclear.length) lines.push(`  low-confidence fragments: ${m.unclear.join(" | ")}`);
    if (m?.alternatives.length) lines.push(`  other possible hearings: ${m.alternatives.join(" | ")}`);
    if (e.correction?.has_errors) lines.push(`  tutor's corrected version: ${e.correction.corrected_text}`);
  }
  return lines.join("\n");
}

export async function analyzePronunciation(req: {
  apiKey: string;
  model: ModelChoice;
  language: LanguageCode;
  level: Level;
  entries: ChatEntry[];
}): Promise<PronunciationReport> {
  const info = LANGUAGES[req.language];
  const client = new Anthropic({ apiKey: req.apiKey, dangerouslyAllowBrowser: true });
  const isOpus = req.model === "opus";

  const system = `You are a ${info.englishName} pronunciation coach for a native Spanish speaker from Latin America (CEFR ${req.level}).

You cannot hear the audio. You only get what the phone's speech recognizer understood, plus its confidence and alternative hearings. Use these clues like a detective:
- A word that does not fit the context but sounds like a word that would fit (e.g. "ship" where "sheep" makes sense, "beach" vs "bitch", "live" vs "leave") probably was mispronounced. Name the intended word and what it was heard as.
- Low-confidence fragments and differing alternative hearings point to unclear words.
- If the student edited the text after speaking, compare what was heard with what they meant: the differences are likely pronunciation problems.
- Ignore pure grammar mistakes here (they are corrected elsewhere) unless they are clearly caused by sound.
Know the typical problems of Spanish speakers in ${info.englishName} (for example vowel length, final consonants, h, v/b, th, sh, z, double consonants, nasal vowels, word stress) and use them to explain, but only report problems the clues support. Do not invent problems: if the clues show none, say so and keep words empty.

Output, all explanations in simple, encouraging Spanish:
- clarity_score: 0-100 estimate of how easy the student was to understand.
- summary_es: 2-3 sentences overall.
- strengths_es: 1-3 things they did well.
- words: up to 6 words to practice. word and practice_sentence are in ${info.englishName}; heard_as is what the recognizer wrote (or "poco claro"); problem_es says what went wrong; how_to_say_es explains how to say it using comparisons with Spanish sounds (no IPA). practice_sentence is short and uses the word.
- sounds_to_practice_es: up to 3 general sounds or habits to work on.`;

  try {
    const response = await client.beta.messages.parse({
      model: MODELS[req.model].id,
      max_tokens: 6000,
      system,
      messages: [{ role: "user", content: describeTurns(req.entries) }],
      output_config: { effort: "medium", format: betaZodOutputFormat(ReportSchema) },
      ...(isOpus
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
    if (response.stop_reason === "refusal") {
      throw new TutorError("No se pudo crear el informe. Inténtalo de nuevo.");
    }
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      throw new TutorError("El informe llegó incompleto. Inténtalo de nuevo.");
    }
    const report = response.parsed_output;
    return { ...report, clarity_score: Math.max(0, Math.min(100, Math.round(report.clarity_score))) };
  } catch (error) {
    if (error instanceof TutorError) throw error;
    if (error instanceof Anthropic.AuthenticationError) {
      throw new TutorError("La clave de API no es válida. Revísala en Ajustes.");
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new TutorError("No hay conexión a internet o el servicio no responde.");
    }
    if (error instanceof Anthropic.APIError) {
      throw new TutorError(`Error del servicio (${error.status ?? "?"}). Inténtalo de nuevo.`);
    }
    throw error;
  }
}

/** Hands the finished conversation to the report screen (route params can't carry it). */
let lastSession: { language: LanguageCode; entries: ChatEntry[] } | null = null;

export function setLastSession(language: LanguageCode, entries: ChatEntry[]): void {
  lastSession = { language, entries };
}

export function getLastSession() {
  return lastSession;
}
