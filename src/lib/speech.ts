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

export interface VoiceInput {
  supported: boolean;
  listening: boolean;
  /** What has been heard so far, updated live while speaking. */
  transcript: string;
  error: string | null;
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
export function useVoiceInput(locale: string, onFinal: (text: string) => void): VoiceInput {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const transcriptRef = useRef("");
  const committedRef = useRef("");
  const interimRef = useRef("");
  const cancelledRef = useRef(false);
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
          interimRef.current = "";
        } else {
          interimRef.current = text;
        }
        const full = joinPhrases(committedRef.current, interimRef.current);
        transcriptRef.current = full;
        setTranscript(full);
      }),
      recognition.addListener("error", (event: ExpoSpeechRecognitionErrorEvent) => {
        if (event.error === "aborted" || event.error === "no-speech") return;
        setError(ERROR_MESSAGES[event.error] ?? "No pude entenderte. Inténtalo otra vez.");
      }),
      recognition.addListener("end", () => {
        setListening(false);
        const text = transcriptRef.current.trim();
        if (text && !cancelledRef.current) onFinalRef.current(text);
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
    transcriptRef.current = "";
    committedRef.current = "";
    interimRef.current = "";
    setTranscript("");
    setListening(true);
    recognition.start({
      lang: locale,
      interimResults: true,
      continuous: true,
      addsPunctuation: true,
    });
  }, [locale]);

  const stop = useCallback(() => {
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
    start,
    stop,
    cancel,
  };
}
