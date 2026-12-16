import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { LanguageCode } from "./languages";
import {
  applyEvent,
  EMPTY_PROGRESS,
  loadProgress,
  saveProgress,
  type ActivityEvent,
  type ProgressData,
} from "./progress";

interface ProgressState {
  progress: ProgressData;
  record: (lang: LanguageCode, event: ActivityEvent) => void;
}

const ProgressContext = createContext<ProgressState | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<ProgressData>(EMPTY_PROGRESS);
  const ref = useRef<ProgressData>(EMPTY_PROGRESS);
  const loaded = useRef(false);
  const pending = useRef<{ lang: LanguageCode; event: ActivityEvent }[]>([]);

  useEffect(() => {
    loadProgress().then((data) => {
      // Apply anything recorded before storage finished loading.
      let next = data;
      for (const p of pending.current) next = applyEvent(next, p.lang, p.event);
      pending.current = [];
      loaded.current = true;
      ref.current = next;
      setProgress(next);
      if (next !== data) saveProgress(next);
    });
  }, []);

  const record = useCallback((lang: LanguageCode, event: ActivityEvent) => {
    if (!loaded.current) {
      pending.current.push({ lang, event });
      return;
    }
    const next = applyEvent(ref.current, lang, event);
    ref.current = next;
    setProgress(next);
    saveProgress(next);
  }, []);

  return <ProgressContext.Provider value={{ progress, record }}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressState {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}
