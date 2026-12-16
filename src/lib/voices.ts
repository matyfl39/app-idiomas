import * as Speech from "expo-speech";

export type Voice = Speech.Voice;

export interface RankedVoice {
  voice: Voice;
  score: number;
  /** Short Spanish description of why this voice is good, for the settings list. */
  tags: string[];
}

let voicesPromise: Promise<Voice[]> | null = null;

/**
 * The phone's installed text-to-speech voices. On Android the TTS engine can
 * take a moment to start, so an empty first answer is retried once.
 */
export function getVoices(): Promise<Voice[]> {
  if (!voicesPromise) {
    voicesPromise = (async () => {
      let voices = await Speech.getAvailableVoicesAsync();
      if (voices.length === 0) {
        await new Promise((r) => setTimeout(r, 1200));
        voices = await Speech.getAvailableVoicesAsync();
      }
      return voices;
    })().catch(() => {
      voicesPromise = null;
      return [];
    });
  }
  return voicesPromise;
}

const normalize = (tag: string) => tag.toLowerCase().replace(/_/g, "-");

/**
 * Score how natural a voice is likely to sound. Higher is better; negative
 * scores are voices to avoid (novelty or very old synthesizers).
 */
function scoreVoice(voice: Voice): { score: number; tags: string[] } {
  const id = voice.identifier.toLowerCase();
  const name = voice.name.toLowerCase();
  let score = 0;
  const tags: string[] = [];

  if (voice.quality === Speech.VoiceQuality.Enhanced) {
    score += 10;
    tags.push("alta calidad");
  }
  // iOS: downloadable Premium / Enhanced voices sound far more natural.
  if (id.includes("premium")) {
    score += 12;
    tags.push("premium");
  } else if (id.includes("enhanced")) {
    score += 6;
  }
  if (id.includes("compact")) score -= 3;
  // iOS novelty voices (Bells, Bad News…) and the old Eloquence engine sound robotic.
  if (id.includes("speech.synthesis.voice")) score -= 30;
  if (id.includes("eloquence")) score -= 15;
  // Android (Google TTS): "network" voices are generated online and sound more natural.
  if (id.includes("network") || name.includes("network")) {
    score += 6;
    tags.push("en línea");
  }
  if (id.includes("legacy")) score -= 5;

  return { score, tags };
}

/** Voices for a locale (e.g. "pt-BR"), best first. Falls back to the same language in other regions. */
export function rankVoices(voices: Voice[], locale: string): RankedVoice[] {
  const wanted = normalize(locale);
  const lang = wanted.split("-")[0];
  const ranked: RankedVoice[] = [];
  for (const voice of voices) {
    const vLocale = normalize(voice.language);
    let regionBonus: number;
    if (vLocale === wanted) regionBonus = 20;
    else if (vLocale.split("-")[0] === lang) regionBonus = 0;
    else continue;
    const { score, tags } = scoreVoice(voice);
    ranked.push({ voice, score: score + regionBonus, tags });
  }
  ranked.sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name));
  return ranked;
}

/**
 * The voice to speak with: the user's pick if it is still installed,
 * otherwise the best-ranked voice, otherwise undefined (system default).
 */
export async function resolveVoice(locale: string, chosenId: string | null | undefined): Promise<string | undefined> {
  const voices = await getVoices();
  if (chosenId && voices.some((v) => v.identifier === chosenId)) return chosenId;
  const best = rankVoices(voices, locale)[0];
  return best && best.score >= 0 ? best.voice.identifier : undefined;
}
