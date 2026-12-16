import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LanguageCode } from "./languages";

const STORE_KEY = "progress_v1";

/** Points ("XP") for each kind of practice. The daily goal is counted in points. */
export const POINTS = {
  message: 1,
  exerciseAnswered: 1,
  exerciseCorrect: 1,
  scenarioFinished: 5,
  reportDone: 3,
  lessonFinished: 5,
} as const;

export interface LanguageStats {
  messages: number;
  spokenMessages: number;
  exercisesAnswered: number;
  exercisesCorrect: number;
  scenariosFinished: number;
  /** Clarity scores from pronunciation reports, oldest first. */
  clarity: { date: string; score: number }[];
}

export interface DayRecord {
  points: number;
  languages: LanguageCode[];
}

export interface ProgressData {
  days: Record<string, DayRecord>;
  stats: Record<LanguageCode, LanguageStats>;
  scenariosDone: Record<string, number>;
  /** Finished lesson unit ids per language. */
  lessonsDone: Record<LanguageCode, string[]>;
}

const emptyStats = (): LanguageStats => ({
  messages: 0,
  spokenMessages: 0,
  exercisesAnswered: 0,
  exercisesCorrect: 0,
  scenariosFinished: 0,
  clarity: [],
});

export const EMPTY_PROGRESS: ProgressData = {
  days: {},
  stats: { en: emptyStats(), pt: emptyStats(), it: emptyStats() },
  scenariosDone: {},
  lessonsDone: { en: [], pt: [], it: [] },
};

/** Local calendar date as YYYY-MM-DD (not UTC, so late-night practice counts for the right day). */
export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export async function loadProgress(): Promise<ProgressData> {
  const raw = await AsyncStorage.getItem(STORE_KEY);
  if (!raw) return EMPTY_PROGRESS;
  try {
    const saved = JSON.parse(raw) as Partial<ProgressData>;
    return {
      days: saved.days ?? {},
      stats: {
        en: { ...emptyStats(), ...saved.stats?.en },
        pt: { ...emptyStats(), ...saved.stats?.pt },
        it: { ...emptyStats(), ...saved.stats?.it },
      },
      scenariosDone: saved.scenariosDone ?? {},
      lessonsDone: { en: [], pt: [], it: [], ...saved.lessonsDone },
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export async function saveProgress(data: ProgressData): Promise<void> {
  await AsyncStorage.setItem(STORE_KEY, JSON.stringify(data));
}

export type ActivityEvent =
  | { kind: "message"; spoken: boolean }
  | { kind: "exercise"; correct: boolean }
  | { kind: "scenario"; scenarioId: string }
  | { kind: "report"; score: number }
  | { kind: "lesson"; unitId: string };

/** Returns a new progress object with the event added for today. */
export function applyEvent(data: ProgressData, lang: LanguageCode, event: ActivityEvent): ProgressData {
  const today = dayKey();
  const stats = { ...data.stats[lang] };
  let points = 0;
  const scenariosDone = { ...data.scenariosDone };
  let lessonsDone = data.lessonsDone;

  switch (event.kind) {
    case "message":
      stats.messages++;
      if (event.spoken) stats.spokenMessages++;
      points = POINTS.message;
      break;
    case "exercise":
      stats.exercisesAnswered++;
      points = POINTS.exerciseAnswered;
      if (event.correct) {
        stats.exercisesCorrect++;
        points += POINTS.exerciseCorrect;
      }
      break;
    case "scenario":
      stats.scenariosFinished++;
      scenariosDone[event.scenarioId] = (scenariosDone[event.scenarioId] ?? 0) + 1;
      points = POINTS.scenarioFinished;
      break;
    case "lesson":
      if (!data.lessonsDone[lang].includes(event.unitId)) {
        lessonsDone = { ...data.lessonsDone, [lang]: [...data.lessonsDone[lang], event.unitId] };
      }
      points = POINTS.lessonFinished;
      break;
    case "report":
      stats.clarity = [...stats.clarity, { date: today, score: event.score }].slice(-30);
      points = POINTS.reportDone;
      break;
  }

  const day = data.days[today] ?? { points: 0, languages: [] };
  return {
    days: {
      ...data.days,
      [today]: {
        points: day.points + points,
        languages: day.languages.includes(lang) ? day.languages : [...day.languages, lang],
      },
    },
    stats: { ...data.stats, [lang]: stats },
    scenariosDone,
    lessonsDone,
  };
}

/**
 * Days in a row where the daily goal was met, counting back from today. If
 * today's goal isn't met yet, the streak still counts up to yesterday, so it
 * only breaks after a full day without reaching the goal.
 */
export function currentStreak(data: ProgressData, dailyGoal: number): number {
  const met = (d: Date) => (data.days[dayKey(d)]?.points ?? 0) >= dailyGoal;
  let cursor = new Date();
  if (!met(cursor)) cursor = addDays(cursor, -1);
  let streak = 0;
  while (met(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function bestStreak(data: ProgressData, dailyGoal: number): number {
  const keys = Object.keys(data.days)
    .filter((k) => data.days[k].points >= dailyGoal)
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of keys) {
    if (prev) {
      const [y, m, d] = prev.split("-").map(Number);
      run = dayKey(addDays(new Date(y, m - 1, d), 1)) === k ? run + 1 : 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

export interface WeekDay {
  key: string;
  label: string;
  points: number;
  met: boolean;
  isToday: boolean;
  isFuture: boolean;
}

const WEEKDAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"];

/** Monday to Sunday of the current week. */
export function thisWeek(data: ProgressData, dailyGoal: number): WeekDay[] {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const monday = addDays(now, -mondayOffset);
  const todayKey = dayKey(now);
  return WEEKDAY_LABELS.map((label, i) => {
    const date = addDays(monday, i);
    const key = dayKey(date);
    const points = data.days[key]?.points ?? 0;
    return {
      key,
      label,
      points,
      met: points >= dailyGoal,
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
  });
}

export function todayPoints(data: ProgressData): number {
  return data.days[dayKey()]?.points ?? 0;
}
