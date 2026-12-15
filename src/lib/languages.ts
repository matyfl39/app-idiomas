export type LanguageCode = "en" | "pt" | "it";

export type Level = "A1" | "A2" | "B1" | "B2" | "C1";

export interface LanguageInfo {
  code: LanguageCode;
  /** Name shown in the app (Spanish). */
  name: string;
  /** Name of the language in English, used in the tutor prompt. */
  englishName: string;
  flag: string;
  /** Locale used for speech recognition and text-to-speech. */
  locale: string;
  defaultLevel: Level;
  /** Tutor persona name, so each language feels like a different person. */
  tutorName: string;
}

export const LANGUAGES: Record<LanguageCode, LanguageInfo> = {
  en: {
    code: "en",
    name: "Inglés",
    englishName: "English",
    flag: "🇺🇸",
    locale: "en-US",
    defaultLevel: "B1",
    tutorName: "Emma",
  },
  pt: {
    code: "pt",
    name: "Portugués",
    englishName: "Brazilian Portuguese",
    flag: "🇧🇷",
    locale: "pt-BR",
    defaultLevel: "A1",
    tutorName: "Lucas",
  },
  it: {
    code: "it",
    name: "Italiano",
    englishName: "Italian",
    flag: "🇮🇹",
    locale: "it-IT",
    defaultLevel: "A1",
    tutorName: "Giulia",
  },
};

export const LANGUAGE_LIST = Object.values(LANGUAGES);

export const LEVELS: { level: Level; label: string }[] = [
  { level: "A1", label: "Principiante" },
  { level: "A2", label: "Básico" },
  { level: "B1", label: "Intermedio" },
  { level: "B2", label: "Intermedio alto" },
  { level: "C1", label: "Avanzado" },
];

export function levelLabel(level: Level): string {
  return LEVELS.find((l) => l.level === level)?.label ?? level;
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  return value === "en" || value === "pt" || value === "it";
}
