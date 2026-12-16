import { useCallback, useEffect, useRef, useState } from "react";
import * as Speech from "expo-speech";
import { resolveVoice } from "./voices";
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionResultEvent,
} from "expo-speech-recognition";

type RecognitionModule = typeof import("expo-speech-recognition").ExpoSpeechRecognitionModule;

/**
 * Speech recognition is a native module that is not part of Expo Go, so it is
 * only present in a development build. Load it lazily so the app still runs
 * (in writing-only mode) when it is missing.
 */
function loadRecognition(): RecognitionModule | null {
  try {
    return require("expo-speech-recognition").ExpoSpeechRecognitionModule as RecognitionModule;
  } catch {
    return null;
  }
}

const recognition = loadRecognition();

export const voiceInputSupported = recognition !== null;

/** Whether the phone can keep a recording of what was said (Android 13+ and iOS). */
function canRecord(): boolean {
  try {
    return recognition?.supportsRecording() ?? false;
  } catch {
    return false;
  }
}

/** Pitch used for every tutor voice. 1 is the voice's natural pitch. */
const PITCH = 1.0;

let speakToken = 0;

/**
 * Speak text out loud in the given locale with the most natural voice the
 * phone has (or the one chosen in Settings).
 */
export async function speak(
  text: string,
  locale: string,
  rate: number,
  voiceId?: string | null,
  onDone?: () => void,
): Promise<void> {
  const token = ++speakToken;
  Speech.stop();
  const voice = await resolveVoice(locale, voiceId);
  // A newer speak() or stop came in while we were looking up the voice.
  if (token !== speakToken) return;
  Speech.speak(text, {
    language: locale,
    voice,
    rate,
    pitch: PITCH,
    onDone,
    onStopped: onDone,
    onError: onDone,
  });
}

export function stopSpeaking(): void {
  speakToken++;
  Speech.stop();
}

const ERROR_MESSAGES: Partial<Record<ExpoSpeechRecognitionErrorEvent["error"], string>> = {
  "not-allowed": "Necesito permiso para usar el micrófono.",
  "language-not-supported": "Tu teléfono no reconoce voz en este idioma. Instala el idioma en los ajustes de voz del teléfono.",
  "service-not-allowed": "El reconocimiento de voz no está disponible en este teléfono.",
  network: "Sin conexión para reconocer tu voz.",
  "audio-capture": "No pude usar el micrófono.",
};

/** Join two recognized phrases, skipping the second if it only repeats the end of the first. */
function joinPhrases(first: string, second: string): string {
  if (!second) return first;
  if (!first) return second;
  if (first.toLowerCase().endsWith(second.toLowerCase())) return first;
  return `${first} ${second}`;
}

/**
 * Clues about how clearly the student spoke, taken from the speech recognizer.
 * Used for the pronunciation report: we never get the audio itself.
 */
export interface SpeechMeta {
  /** Exactly what the recognizer understood. */
  heard: string;
  /** Average recognizer confidence from 0 to 1, or null when the phone doesn't report it. */
  confidence: number | null;
  /** Words or short fragments the recognizer was unsure about. */
  unclear: string[];
  /** Other ways the recognizer thought the phrase could have been said. */
  alternatives: string[];
  /** Local recording of what was said, when recording was requested and the phone supports it. */
  audioUri?: string;
}

const UNCLEAR_BELOW = 0.6;
/** Safety limits for restarting recognition after pauses. */
const MAX_RESTARTS = 30;
const MAX_SESSION_MS = 3 * 60 * 1000;

export interface VoiceInput {
  supported: boolean;
  listening: boolean;
  /** What has been heard so far, updated live while speaking. */
  transcript: string;
  error: string | null;
  /** Recording of the last attempt, when recording was requested and supported. */
  recordingUri: string | null;
  start: () => Promise<void>;
  /** Stop listening; the final transcript arrives through onFinal. */
  stop: () => void;
  cancel: () => void;
}

/**
 * Hook for push-to-talk voice input. Call start() when the user presses the
 * mic button and stop() when they release it (or tap again). When recognition
 * ends with some text, onFinal receives it.
 */
export function useVoiceInput(
  locale: string,
  onFinal: (text: string, meta: SpeechMeta) => void,
  options: {
    record?: boolean;
    /** Words the student is likely to say (e.g. the sentence to read), to help the recognizer. */
    hints?: string[];
  } = {},
): VoiceInput {
  const record = !!options.record && canRecord();
  const hintsRef = useRef<string[]>([]);
  hintsRef.current = options.hints ?? [];
  const audioUriRef = useRef<string | null>(null);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const transcriptRef = useRef("");
  const committedRef = useRef("");
  const interimRef = useRef("");
  const metaRef = useRef<{ confidences: number[]; unclear: string[]; alternatives: string[] }>({
    confidences: [],
    unclear: [],
    alternatives: [],
  });
  const cancelledRef = useRef(false);
  const userStoppedRef = useRef(false);
  const fatalRef = useRef(false);
  const sessionRef = useRef<{
    options: Parameters<NonNullable<typeof recognition>["start"]>[0];
    restarts: number;
    startedAt: number;
  } | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => {
    if (!recognition) return;
    const subs = [
      recognition.addListener("result", (event: ExpoSpeechRecognitionResultEvent) => {
        const text = (event.results[0]?.transcript ?? "").trim();
        // In continuous mode Android reports each phrase separately: a final
        // result closes a phrase and the next results start from empty. Keep
        // the closed phrases and append the one still being spoken, so a long
        // answer with pauses is not reduced to its last phrase. (iOS sends the
        // whole text every time and only one final result, so this also works.)
        if (event.isFinal) {
          if (text) committedRef.current = joinPhrases(committedRef.current, text);
          const best = event.results[0];
          if (best) {
            const meta = metaRef.current;
            if (best.confidence > 0) meta.confidences.push(best.confidence);
            for (const seg of best.segments ?? []) {
              if (seg.confidence >= 0 && seg.confidence < UNCLEAR_BELOW && seg.segment.trim()) {
                meta.unclear.push(seg.segment.trim());
              }
            }
            for (const alt of event.results.slice(1)) {
              const t = alt.transcript.trim();
              if (t && t.toLowerCase() !== text.toLowerCase()) meta.alternatives.push(t);
            }
          }
          interimRef.current = "";
        } else {
          interimRef.current = text;
        }
        const full = joinPhrases(committedRef.current, interimRef.current);
        transcriptRef.current = full;
        setTranscript(full);
      }),
      recognition.addListener("error", (event: ExpoSpeechRecognitionErrorEvent) => {
        // Silence or "didn't catch that" just ends a segment; we keep listening.
        if (event.error === "aborted" || event.error === "no-speech" || event.error === "speech-timeout") return;
        fatalRef.current = true;
        setError(ERROR_MESSAGES[event.error] ?? "No pude entenderte. Inténtalo otra vez.");
      }),
      recognition.addListener("audioend", (event: { uri: string | null }) => {
        audioUriRef.current = event.uri;
        if (event.uri) setRecordingUri(event.uri);
      }),
      recognition.addListener("end", () => {
        // Many Android phones end recognition after a short pause even in
        // continuous mode. Until the user taps stop, start again and keep
        // adding to what was already heard.
        const s = sessionRef.current;
        if (
          s &&
          !userStoppedRef.current &&
          !cancelledRef.current &&
          !fatalRef.current &&
          s.restarts < MAX_RESTARTS &&
          Date.now() - s.startedAt < MAX_SESSION_MS
        ) {
          s.restarts++;
          if (interimRef.current) {
            committedRef.current = joinPhrases(committedRef.current, interimRef.current);
            interimRef.current = "";
          }
          try {
            recognition.start(s.options);
            return;
          } catch {
            // Fall through and finish normally.
          }
        }
        sessionRef.current = null;
        setListening(false);
        const text = transcriptRef.current.trim();
        if (text && !cancelledRef.current) {
          const m = metaRef.current;
          onFinalRef.current(text, {
            heard: text,
            confidence: m.confidences.length
              ? m.confidences.reduce((a, b) => a + b, 0) / m.confidences.length
              : null,
            unclear: m.unclear.slice(0, 10),
            alternatives: m.alternatives.slice(0, 4),
            audioUri: audioUriRef.current ?? undefined,
          });
        }
        transcriptRef.current = "";
        setTranscript("");
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  const start = useCallback(async () => {
    if (!recognition) return;
    setError(null);
    stopSpeaking();
    const permission = await recognition.requestPermissionsAsync();
    if (!permission.granted) {
      setError("Necesito permiso para usar el micrófono y el reconocimiento de voz.");
      return;
    }
    cancelledRef.current = false;
    userStoppedRef.current = false;
    fatalRef.current = false;
    transcriptRef.current = "";
    committedRef.current = "";
    interimRef.current = "";
    metaRef.current = { confidences: [], unclear: [], alternatives: [] };
    audioUriRef.current = null;
    setRecordingUri(null);
    setTranscript("");
    setListening(true);
    const startOptions = {
      lang: locale,
      interimResults: true,
      continuous: true,
      addsPunctuation: true,
      maxAlternatives: 3,
      ...(hintsRef.current.length ? { contextualStrings: hintsRef.current.slice(0, 100) } : {}),
      ...(record ? { recordingOptions: { persist: true } } : {}),
    };
    // A recording must stay one file, so recorded attempts are not restarted.
    sessionRef.current = record ? null : { options: startOptions, restarts: 0, startedAt: Date.now() };
    recognition.start(startOptions);
  }, [locale, record]);

  const stop = useCallback(() => {
    userStoppedRef.current = true;
    recognition?.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    recognition?.abort();
  }, []);

  return {
    supported: recognition !== null,
    listening,
    transcript,
    error,
    recordingUri,
    start,
    stop,
    cancel,
  };
}
