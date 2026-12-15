import { useCallback, useEffect, useRef, useState } from "react";
import * as Speech from "expo-speech";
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

/** Speak text out loud with the phone's voice in the given locale. */
export function speak(text: string, locale: string, rate: number, onDone?: () => void): void {
  Speech.stop();
  Speech.speak(text, {
    language: locale,
    rate,
    onDone,
    onStopped: onDone,
    onError: onDone,
  });
}

export function stopSpeaking(): void {
  Speech.stop();
}

const ERROR_MESSAGES: Partial<Record<ExpoSpeechRecognitionErrorEvent["error"], string>> = {
  "not-allowed": "Necesito permiso para usar el micrófono.",
  "language-not-supported": "Tu teléfono no reconoce voz en este idioma. Instala el idioma en los ajustes de voz del teléfono.",
  "service-not-allowed": "El reconocimiento de voz no está disponible en este teléfono.",
  network: "Sin conexión para reconocer tu voz.",
  "audio-capture": "No pude usar el micrófono.",
};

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
  const cancelledRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => {
    if (!recognition) return;
    const subs = [
      recognition.addListener("result", (event: ExpoSpeechRecognitionResultEvent) => {
        const text = event.results[0]?.transcript ?? "";
        transcriptRef.current = text;
        setTranscript(text);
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
