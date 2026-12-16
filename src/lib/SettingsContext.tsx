import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  DEFAULT_SETTINGS,
  loadApiKey,
  loadSettings,
  saveApiKey,
  saveSettings,
  type Settings,
} from "./settings";

interface SettingsState {
  ready: boolean;
  settings: Settings;
  apiKey: string | null;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  setApiKey: (key: string) => Promise<void>;
}

const SettingsContext = createContext<SettingsState | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [apiKey, setApiKeyState] = useState<string | null>(null);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    Promise.all([loadSettings(), loadApiKey()])
      .then(([s, key]) => {
        settingsRef.current = s;
        setSettings(s);
        setApiKeyState(key);
      })
      .finally(() => setReady(true));
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await saveSettings(next);
  }, []);

  const setApiKey = useCallback(async (key: string) => {
    await saveApiKey(key);
    setApiKeyState(key.trim() || null);
  }, []);

  return (
    <SettingsContext.Provider value={{ ready, settings, apiKey, updateSettings, setApiKey }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsState {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
