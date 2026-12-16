import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { LANGUAGES, type LanguageCode, type Level } from "./languages";

const API_KEY_STORE_KEY = "anthropic_api_key";
const SETTINGS_KEY = "settings_v1";

export type ModelChoice = "haiku" | "opus";

export const MODELS: Record<ModelChoice, { id: string; label: string; description: string }> = {
  haiku: {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    description: "Rápido y muy económico. Ideal para practicar todos los días.",
  },
  opus: {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    description: "Máxima calidad en explicaciones. Más lento y más caro.",
  },
};

export interface Settings {
  model: ModelChoice;
  levels: Record<LanguageCode, Level>;
  /** Text-to-speech rate. 1 is normal speed. */
  speechRate: number;
  /** Read the tutor replies out loud automatically. */
  autoSpeak: boolean;
  /** Chosen text-to-speech voice per language; null picks the best one automatically. */
  voices: Record<LanguageCode, string | null>;
  /** Points needed per day to keep the streak. */
  dailyGoal: number;
  /** Days per week the student wants to reach the daily goal. */
  weeklyDays: number;
}

export const DAILY_GOALS = [
  { value: 10, label: "Suave", description: "unos 5 minutos" },
  { value: 20, label: "Normal", description: "unos 10 minutos" },
  { value: 40, label: "Intenso", description: "unos 20 minutos" },
];

export const WEEKLY_DAYS = [3, 5, 7];

export const SPEECH_RATES = [
  { value: 0.8, label: "Lenta" },
  { value: 1.0, label: "Normal" },
  { value: 1.15, label: "Rápida" },
];

export const DEFAULT_SETTINGS: Settings = {
  model: "haiku",
  levels: {
    en: LANGUAGES.en.defaultLevel,
    pt: LANGUAGES.pt.defaultLevel,
    it: LANGUAGES.it.defaultLevel,
  },
  speechRate: 1.0,
  autoSpeak: true,
  voices: { en: null, pt: null, it: null },
  dailyGoal: 20,
  weeklyDays: 5,
};

export async function loadSettings(): Promise<Settings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const saved = JSON.parse(raw) as Partial<Settings>;
    const merged: Settings = {
      ...DEFAULT_SETTINGS,
      ...saved,
      levels: { ...DEFAULT_SETTINGS.levels, ...saved.levels },
      voices: { ...DEFAULT_SETTINGS.voices, ...saved.voices },
    };
    // Older versions used other speed values; snap to the closest current one.
    if (!SPEECH_RATES.some((r) => r.value === merged.speechRate)) {
      merged.speechRate = DEFAULT_SETTINGS.speechRate;
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/** The API key lives in the phone's secure storage (Keychain / Keystore). */
export async function loadApiKey(): Promise<string | null> {
  return SecureStore.getItemAsync(API_KEY_STORE_KEY);
}

export async function saveApiKey(key: string): Promise<void> {
  const trimmed = key.trim();
  if (trimmed) {
    await SecureStore.setItemAsync(API_KEY_STORE_KEY, trimmed);
  } else {
    await SecureStore.deleteItemAsync(API_KEY_STORE_KEY);
  }
}
