"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RecognitionResult = {
  isFinal: boolean;
  0: { transcript: string };
};

type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
};

type RecognitionErrorEvent = { error: string };

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
};

type RecognitionCtor = new () => Recognition;

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser, or type your question.",
  "service-not-allowed": "Microphone access is blocked. Allow it in your browser, or type your question.",
  "audio-capture": "No microphone was found. Plug one in, or type your question.",
  network: "Voice input needs a connection. Type your question instead.",
  "no-speech": "I didn't hear anything. Try again, or type your question.",
  "language-not-supported": "This language isn't available for voice input. Type your question instead.",
};

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function useVoiceInput(onResult: (text: string) => void, lang?: string) {
  const [checked, setChecked] = useState(false);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const resultRef = useRef(onResult);
  const heardRef = useRef(false);
  const erroredRef = useRef(false);
  resultRef.current = onResult;

  useEffect(() => {
    setSupported(!!recognitionCtor());
    setChecked(true);
  }, []);

  const stop = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.stop();
    } catch {
      rec.abort();
    }
  }, []);

  // Silent stop for when the mic is not the thing the learner is using
  // (they typed, picked a starter, or resumed playback).
  const cancel = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    recognitionRef.current = null;
    try {
      rec.abort();
    } catch {
      // Already stopped.
    }
    setListening(false);
    setInterim("");
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setError("Voice input isn't available in this browser. Type your question instead.");
      return;
    }
    recognitionRef.current?.abort();

    const rec = new Ctor();
    rec.lang = lang || navigator.language || "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    heardRef.current = false;
    erroredRef.current = false;
    setError(null);
    setInterim("");

    rec.onstart = () => {
      if (recognitionRef.current !== rec) return;
      setListening(true);
      setError(null);
    };
    rec.onresult = (event) => {
      if (recognitionRef.current !== rec) return;
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += transcript;
        else interimText += transcript;
      }
      setInterim(interimText.trim());
      const text = finalText.trim();
      if (!text) return;
      heardRef.current = true;
      setInterim("");
      resultRef.current(text);
    };
    rec.onerror = (event) => {
      if (recognitionRef.current !== rec) return;
      if (event.error === "aborted") return;
      erroredRef.current = true;
      setError(ERRORS[event.error] ?? "Voice input failed. Try again, or type your question.");
    };
    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;
      setListening(false);
      setInterim("");
      if (!heardRef.current && !erroredRef.current) {
        setError("I didn't catch a question. Try again, or type it.");
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError("The microphone couldn't start. Try again, or type your question.");
    }
  }, [lang]);

  const toggle = useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  const clearError = useCallback(() => setError(null), []);

  useEffect(
    () => () => {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec?.abort();
    },
    [],
  );

  return { checked, supported, listening, interim, error, start, stop, cancel, toggle, clearError };
}
