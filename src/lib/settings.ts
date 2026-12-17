import type { BoardThemeId } from "./board/theme";
import { DEFAULT_SPEECH, type SpeechSettings } from "./useSpeech";

export type AppSettings = {
  apiKey: string;
  speech: SpeechSettings;
  theme: BoardThemeId;
  reduceMotion: boolean;
  captions: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: "",
  speech: DEFAULT_SPEECH,
  theme: "midnight",
  reduceMotion: false,
  captions: true,
};

const KEY = "lumen.settings.v1";

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      speech: { ...DEFAULT_SPEECH, ...(parsed.speech ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private mode or a full quota: settings simply won't persist.
  }
}
