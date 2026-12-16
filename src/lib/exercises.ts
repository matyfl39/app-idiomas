import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { LANGUAGES, levelLabel, type LanguageCode, type Level } from "./languages";
import { MODELS, type ModelChoice } from "./settings";
import { TutorError } from "./tutor";

export const EXERCISE_TYPES = ["multiple_choice", "fill_blank", "translate", "reorder", "speak"] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

const ExerciseSchema = z.object({
  type: z.enum(EXERCISE_TYPES),
  /** Short instruction in Spanish, e.g. "Elige la palabra correcta". */
  instruction_es: z.string(),
  /** What the student sees: a sentence, a Spanish phrase to translate, etc. */
  prompt: z.string(),
  /** Only for multiple_choice: 3-4 options. Empty for other types. */
  options: z.array(z.string()),
  correct_answer: z.string(),
  /** Other answers that are also right (for translate / fill_blank). */
  accepted_answers: z.array(z.string()),
  explanation_es: z.string(),
});

const ExerciseSetSchema = z.object({
  title_es: z.string(),
  exercises: z.array(ExerciseSchema),
});

export type Exercise = z.infer<typeof ExerciseSchema>;
export type ExerciseSet = z.infer<typeof ExerciseSetSchema>;

export const TOPICS = [
  { id: "random", label: "🎲 Variado" },
  { id: "daily", label: "☀️ Rutina diaria" },
  { id: "food", label: "🍝 Comida" },
  { id: "travel", label: "✈️ Viajes" },
  { id: "work", label: "💼 Trabajo y estudios" },
  { id: "shopping", label: "🛍️ Compras" },
  { id: "people", label: "👥 Familia y amigos" },
] as const;
export type TopicId = (typeof TOPICS)[number]["id"];

const TOPIC_PROMPTS: Record<TopicId, string> = {
  random: "a mix of everyday topics",
  daily: "daily routine and free time",
  food: "food, cooking and ordering at restaurants",
  travel: "travel, directions, hotels and transport",
  work: "work, university and studying",
  shopping: "shopping, prices and clothes",
  people: "family, friends and describing people",
};

function systemPrompt(language: LanguageCode, level: Level): string {
  const info = LANGUAGES[language];
  return `You create short practice exercises in ${info.englishName} for a native Spanish speaker from Latin America at CEFR level ${level} ("${levelLabel(level)}").

Rules for every exercise:
- Match the level strictly: A1-A2 use very common words and present/simple past; B1+ may use more tenses and idioms.
- instruction_es and explanation_es are in simple Spanish. The explanation says in one or two short sentences why the answer is right (grammar rule or meaning).
- correct_answer is always in ${info.englishName} and must be unambiguous.
- Fill unused fields with an empty string or empty list.

Exercise types:
- multiple_choice: prompt is a ${info.englishName} sentence with "___" for the missing word, or a question about meaning. options has 3 or 4 choices in ${info.englishName}, exactly one equal to correct_answer.
- fill_blank: prompt is a ${info.englishName} sentence with exactly one "___". The student types the missing word or words. correct_answer is only the missing part; accepted_answers lists other correct fillers. Put the Spanish meaning of the full sentence in parentheses at the end of prompt.
- translate: prompt is a short Spanish sentence. correct_answer is a natural ${info.englishName} translation; accepted_answers lists 2-4 other correct translations.
- reorder: prompt is the Spanish meaning. correct_answer is a ${info.englishName} sentence of 4-9 words that the student will rebuild from shuffled words. Avoid commas.
- speak: prompt is a ${info.englishName} sentence of 4-10 words to read aloud, useful in real life. correct_answer is the same sentence.`;
}

export interface ExerciseRequest {
  apiKey: string;
  model: ModelChoice;
  language: LanguageCode;
  level: Level;
  topic: TopicId;
  /** When practicing a lesson: its title and the words it taught, to build exercises only from them. */
  lesson?: { title: string; vocabulary: string[] };
}

export async function generateExercises(req: ExerciseRequest): Promise<ExerciseSet> {
  const client = new Anthropic({ apiKey: req.apiKey, dangerouslyAllowBrowser: true });
  const isOpus = req.model === "opus";
  try {
    const response = await client.beta.messages.parse({
      model: MODELS[req.model].id,
      max_tokens: 8000,
      system: systemPrompt(req.language, req.level),
      messages: [
        {
          role: "user",
          content: `${
            req.lesson
              ? `Create a set of 8 exercises to practice the lesson "${req.lesson.title}". The student just learned it and knows almost nothing else, so use ONLY these words and phrases plus the most basic function words: ${req.lesson.vocabulary.join("; ")}. Keep every sentence very short.`
              : `Create a set of 8 exercises about ${TOPIC_PROMPTS[req.topic]}.`
          } Use this order of types: multiple_choice, fill_blank, reorder, translate, speak, multiple_choice, fill_blank, translate. Give the set a short, friendly Spanish title in title_es.`,
        },
      ],
      output_config: {
        effort: "low",
        format: betaZodOutputFormat(ExerciseSetSchema),
      },
      ...(isOpus
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
    if (response.stop_reason === "refusal") {
      throw new TutorError("No se pudieron crear los ejercicios. Prueba con otro tema.");
    }
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      throw new TutorError("Los ejercicios llegaron incompletos. Inténtalo de nuevo.");
    }
    return {
      ...response.parsed_output,
      exercises: response.parsed_output.exercises.filter(isUsable),
    };
  } catch (error) {
    if (error instanceof TutorError) throw error;
    if (error instanceof Anthropic.AuthenticationError) {
      throw new TutorError("La clave de API no es válida. Revísala en Ajustes.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new TutorError("Demasiadas solicitudes seguidas. Espera unos segundos.");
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

/** Drop exercises the model got structurally wrong so the screen never breaks. */
function isUsable(ex: Exercise): boolean {
  if (!ex.correct_answer.trim() || !ex.prompt.trim()) return false;
  if (ex.type === "multiple_choice") {
    return ex.options.length >= 2 && ex.options.some((o) => normalizeAnswer(o) === normalizeAnswer(ex.correct_answer));
  }
  if (ex.type === "reorder") return ex.correct_answer.trim().split(/\s+/).length >= 2;
  return true;
}

/** Lowercase and drop punctuation, apostrophes and extra spaces, so small typing differences don't count as wrong. */
export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[.,!?¿¡;:"“”()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Words of a sentence, without punctuation, for reorder and speak exercises. */
export function sentenceWords(text: string): string[] {
  return normalizeAnswer(text).split(" ").filter(Boolean);
}

export function isCorrect(ex: Exercise, answer: string): boolean {
  const given = normalizeAnswer(answer);
  if (!given) return false;
  return [ex.correct_answer, ...ex.accepted_answers].some((a) => normalizeAnswer(a) === given);
}

/**
 * For speak exercises: share of the target words the recognizer heard, in order.
 * Speech recognition is imperfect, so 80% or more counts as correct.
 */
export function speakScore(target: string, heard: string): number {
  const want = sentenceWords(target);
  const got = sentenceWords(heard);
  if (want.length === 0) return 0;
  let i = 0;
  let matched = 0;
  for (const word of got) {
    const idx = want.indexOf(word, i);
    if (idx >= 0) {
      matched++;
      i = idx + 1;
    }
  }
  return matched / want.length;
}

export function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
