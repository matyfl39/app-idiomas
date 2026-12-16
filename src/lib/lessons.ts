import AsyncStorage from "@react-native-async-storage/async-storage";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { LANGUAGES, type LanguageCode } from "./languages";
import { MODELS, type ModelChoice } from "./settings";
import { TutorError } from "./tutor";

export interface Unit {
  id: string;
  emoji: string;
  title: string;
  /** What the lesson must cover (English, for the prompt). */
  covers: string;
}

/** A beginner path, from zero to everyday basics. Same units for every language. */
export const UNITS: Unit[] = [
  { id: "u01", emoji: "👋", title: "Saludos y presentarte", covers: "greetings, goodbyes, saying your name, where you are from, please/thank you" },
  { id: "u02", emoji: "🔤", title: "Cómo suena el idioma", covers: "the alphabet and the key sounds that differ from Spanish, with very common example words" },
  { id: "u03", emoji: "🔢", title: "Números y edad", covers: "numbers 0-20 and tens to 100, asking and saying age and phone numbers" },
  { id: "u04", emoji: "🧍", title: "Ser y estar", covers: "the verb to be (and its equivalents) with personal pronouns, describing yourself and how you feel" },
  { id: "u05", emoji: "👨‍👩‍👧", title: "La familia", covers: "family members, possessives (my, your, his/her), describing family" },
  { id: "u06", emoji: "🍎", title: "Comida y bebidas", covers: "common food and drinks, I want / I would like, ordering simply, articles" },
  { id: "u07", emoji: "☀️", title: "Mi rutina diaria", covers: "present tense of common regular verbs, daily routine actions" },
  { id: "u08", emoji: "🕒", title: "Días y horas", covers: "days of the week, telling the time, months, at/on with time expressions" },
  { id: "u09", emoji: "🏙️", title: "La ciudad", covers: "places in the city, there is/there are, where is…?, simple directions" },
  { id: "u10", emoji: "❤️", title: "Gustos", covers: "expressing likes and dislikes, hobbies, asking what someone likes" },
  { id: "u11", emoji: "🛒", title: "De compras", covers: "how much is it, prices, colors, sizes, this/that" },
  { id: "u12", emoji: "⏪", title: "Hablar del pasado", covers: "the most common past tense with frequent verbs, yesterday/last week" },
  { id: "u13", emoji: "⏩", title: "Planes y futuro", covers: "talking about plans and the near future, tomorrow/next week" },
  { id: "u14", emoji: "❓", title: "Hacer preguntas", covers: "question words (what, where, when, who, why, how) and forming questions" },
];

const LessonSchema = z.object({
  intro_es: z.string(),
  sections: z.array(
    z.object({
      title_es: z.string(),
      explanation_es: z.string(),
      items: z.array(
        z.object({
          target: z.string(),
          spanish: z.string(),
          sounds_like_es: z.string(),
          note_es: z.string(),
        }),
      ),
    }),
  ),
  tip_es: z.string(),
  quiz: z.array(
    z.object({
      question_es: z.string(),
      options: z.array(z.string()),
      correct_index: z.number(),
      explanation_es: z.string(),
    }),
  ),
});

export type Lesson = z.infer<typeof LessonSchema>;

const cacheKey = (lang: LanguageCode, unitId: string) => `lesson_v1_${lang}_${unitId}`;

export async function loadCachedLesson(lang: LanguageCode, unitId: string): Promise<Lesson | null> {
  const raw = await AsyncStorage.getItem(cacheKey(lang, unitId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Lesson;
  } catch {
    return null;
  }
}

/**
 * Writes the lesson with Claude the first time and keeps it on the phone, so
 * reopening it later is instant and costs nothing.
 */
export async function getLesson(req: {
  apiKey: string;
  model: ModelChoice;
  language: LanguageCode;
  unit: Unit;
  refresh?: boolean;
}): Promise<Lesson> {
  if (!req.refresh) {
    const cached = await loadCachedLesson(req.language, req.unit.id);
    if (cached) return cached;
  }
  const info = LANGUAGES[req.language];
  const client = new Anthropic({ apiKey: req.apiKey, dangerouslyAllowBrowser: true });
  const isOpus = req.model === "opus";

  const system = `You are a patient ${info.englishName} teacher writing a lesson for a native Spanish speaker from Latin America who is starting from zero. Teach in Spanish, like a good textbook plus a friendly tutor.

Lesson rules:
- intro_es: 2-3 sentences in Spanish saying what they will learn and why it is useful.
- 3 or 4 sections. Each has a Spanish title, a short clear explanation in Spanish (compare with Spanish when it helps, point out false friends and typical mistakes of Spanish speakers), and 4-8 items.
- Each item: target is a word or short phrase in ${info.englishName} (natural, everyday, correct spelling with accents); spanish is its meaning; sounds_like_es is an approximate pronunciation written with Spanish spelling and the stressed syllable in CAPITALS (e.g. for English "water" → "UO-ter"); note_es is an optional short usage note or empty.
- Use only very common, useful vocabulary. Keep grammar simple and explained in plain words, no jargon without explanation.
- tip_es: one practical tip to remember the lesson.
- quiz: 5 quick multiple-choice questions in Spanish that check the lesson (meaning, choosing the right form, or completing a phrase). 3 or 4 options each, options may be in ${info.englishName}; correct_index is 0-based; explanation_es is one short sentence.`;

  try {
    const response = await client.beta.messages.parse({
      model: MODELS[req.model].id,
      max_tokens: 12000,
      system,
      messages: [{ role: "user", content: `Lesson topic: "${req.unit.title}". It must cover: ${req.unit.covers}.` }],
      output_config: { effort: "medium", format: betaZodOutputFormat(LessonSchema) },
      ...(isOpus
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
    if (response.stop_reason === "refusal") {
      throw new TutorError("No se pudo preparar la lección. Inténtalo de nuevo.");
    }
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      throw new TutorError("La lección llegó incompleta. Inténtalo de nuevo.");
    }
    const lesson = response.parsed_output;
    lesson.quiz = lesson.quiz.filter(
      (q) => q.options.length >= 2 && q.correct_index >= 0 && q.correct_index < q.options.length,
    );
    await AsyncStorage.setItem(cacheKey(req.language, req.unit.id), JSON.stringify(lesson));
    return lesson;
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

export function findUnit(id: string | undefined): Unit | undefined {
  return UNITS.find((u) => u.id === id);
}
