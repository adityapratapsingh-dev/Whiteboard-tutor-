"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { estimateSpeechMs, pickBestVoice } from "./player";
import { naturalSpeech, speechChunks } from "./voice";

export type VoiceEngine = "browser" | "groq" | "off";
export type SpeechSettings = {
  engine: VoiceEngine;
  voiceURI: string;
  groqVoice: string;
  rate: number;
  pitch: number;
  volume: number;
};

export const DEFAULT_SPEECH: SpeechSettings = {
  engine: "browser",
  voiceURI: "",
  groqVoice: "Celeste-PlayAI",
  rate: 0.95,
  pitch: 1.0,
  volume: 1,
};

export const GROQ_VOICES = [
  "Celeste-PlayAI",
  "Cheyenne-PlayAI",
  "Aria-PlayAI",
  "Atlas-PlayAI",
  "Basil-PlayAI",
  "Briggs-PlayAI",
  "Calum-PlayAI",
  "Chip-PlayAI",
  "Cillian-PlayAI",
  "Deedee-PlayAI",
  "Fritz-PlayAI",
  "Gail-PlayAI",
  "Indira-PlayAI",
  "Jennifer-PlayAI",
  "Mason-PlayAI",
  "Mikail-PlayAI",
  "Mitch-PlayAI",
  "Nia-PlayAI",
  "Quinn-PlayAI",
  "Ruby-PlayAI",
  "Serena-PlayAI",
  "Thunder-PlayAI",
];

type SpeakArgs = {
  text: string;
  onStart?: () => void;
  onEnd?: () => void;
  onBoundary?: (charIndex: number) => void;
  onError?: (message: string) => void;
};

export function useSpeech(settings: SpeechSettings, apiKey: string, onGroqFallback?: () => void) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [groqBroken, setGroqBroken] = useState(false);
  const runRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const bestVoice = useMemo(() => pickBestVoice(voices), [voices]);
  const chosenVoice = useMemo(
    () => voices.find((v) => v.voiceURI === settings.voiceURI) ?? bestVoice,
    [voices, settings.voiceURI, bestVoice],
  );

  const cleanupAudio = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    runRef.current += 1;
    cleanupAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, [cleanupAudio]);

  const speakBrowser = useCallback(
    (args: SpeakArgs, run: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        args.onEnd?.();
        return;
      }
      const s = settingsRef.current;
      const available = window.speechSynthesis.getVoices();
      if (!available.length) {
        args.onStart?.();
        const ms = estimateSpeechMs(args.text, s.rate);
        timerRef.current = window.setTimeout(() => {
          if (run === runRef.current) args.onEnd?.();
        }, ms);
        return;
      }

      const chunks = speechChunks(args.text, 160);
      if (!chunks.length) {
        args.onStart?.();
        args.onEnd?.();
        return;
      }

      const voice = chosenVoice;
      let index = 0;
      let started = false;
      let ended = false;

      const finish = () => {
        if (ended || run !== runRef.current) return;
        ended = true;
        if (timerRef.current) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        setSpeaking(false);
        args.onEnd?.();
      };

      const next = () => {
        if (run !== runRef.current || ended) return;
        if (index >= chunks.length) {
          finish();
          return;
        }
        const chunk = chunks[index++];
        const spoken = naturalSpeech(chunk.text);
        if (!spoken) {
          next();
          return;
        }
        if (!started) {
          started = true;
          setSpeaking(true);
          args.onStart?.();
        }
        const utter = new SpeechSynthesisUtterance(spoken);
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang;
        }
        utter.rate = Math.max(0.7, Math.min(1.2, s.rate));
        utter.pitch = Math.max(0.8, Math.min(1.2, s.pitch));
        utter.volume = Math.max(0, Math.min(1, s.volume));

        let chunkDone = false;
        const advance = () => {
          if (chunkDone || run !== runRef.current || ended) return;
          chunkDone = true;
          if (timerRef.current) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          window.setTimeout(() => {
            if (run === runRef.current && !ended) next();
          }, chunk.pause);
        };

        utter.onstart = () => {
          if (run !== runRef.current) return;
          if (!started) {
            started = true;
            setSpeaking(true);
            args.onStart?.();
          }
        };
        utter.onboundary = (event) => {
          if (run !== runRef.current || typeof event.charIndex !== "number") return;
          const frac = Math.min(1, event.charIndex / Math.max(1, spoken.length));
          args.onBoundary?.(chunk.offset + Math.round(frac * chunk.text.length));
        };
        utter.onend = advance;
        utter.onerror = (event) => {
          if (run !== runRef.current) return;
          if (event.error === "interrupted" || event.error === "canceled") return;
          if (event.error === "not-allowed") {
            finish();
            return;
          }
          args.onError?.(event.error);
          advance();
        };

        // A voice that never fires onend should not stall the lesson.
        timerRef.current = window.setTimeout(advance, estimateSpeechMs(chunk.text, s.rate) + 2500);
        try {
          window.speechSynthesis.speak(utter);
        } catch {
          advance();
        }
      };

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Some browsers throw while the queue is settling; the next speak
        // still works, so this is intentionally ignored.
      }
      next();
    },
    [chosenVoice],
  );

  const speakGroq = useCallback(
    async (args: SpeakArgs, run: number): Promise<boolean> => {
      const s = settingsRef.current;
      const spoken = naturalSpeech(args.text) || args.text;
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { "x-groq-key": apiKey } : {}),
          },
          body: JSON.stringify({ text: spoken, voice: s.groqVoice }),
        });
        if (!res.ok) return false;
        const blob = await res.blob();
        if (run !== runRef.current) return true;
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.volume = Math.max(0, Math.min(1, s.volume));
        audio.playbackRate = Math.max(0.8, Math.min(1.2, s.rate));
        let ended = false;
        const finish = () => {
          if (ended || run !== runRef.current) return;
          ended = true;
          cleanupAudio();
          setSpeaking(false);
          args.onEnd?.();
        };
        audio.onplay = () => {
          if (run !== runRef.current) return;
          setSpeaking(true);
          args.onStart?.();
          const duration = Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration * 1000
            : estimateSpeechMs(args.text, s.rate);
          const started = performance.now();
          timerRef.current = window.setInterval(() => {
            const frac = Math.min(1, (performance.now() - started) / Math.max(500, duration));
            args.onBoundary?.(Math.floor(frac * args.text.length));
          }, 90);
        };
        audio.onended = finish;
        audio.onerror = finish;
        await audio.play();
        return true;
      } catch {
        return false;
      }
    },
    [apiKey, cleanupAudio],
  );

  const speak = useCallback(
    async (args: SpeakArgs) => {
      cancel();
      const run = runRef.current;
      const s = settingsRef.current;
      if (s.engine === "off") {
        args.onStart?.();
        const ms = estimateSpeechMs(args.text, s.rate);
        timerRef.current = window.setTimeout(() => {
          if (run === runRef.current) args.onEnd?.();
        }, ms);
        return;
      }
      if (s.engine === "groq" && !groqBroken) {
        const ok = await speakGroq(args, run);
        if (run !== runRef.current) return;
        if (ok) return;
        setGroqBroken(true);
        onGroqFallback?.();
        speakBrowser(args, run);
        return;
      }
      speakBrowser(args, run);
    },
    [cancel, groqBroken, onGroqFallback, speakBrowser, speakGroq],
  );

  useEffect(() => () => cancel(), [cancel]);

  return { voices, bestVoice, chosenVoice, speaking, speak, cancel, groqBroken, supported: typeof window !== "undefined" && "speechSynthesis" in window };
}
