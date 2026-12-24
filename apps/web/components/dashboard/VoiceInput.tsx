"use client";

import { Mic, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Minimal shape of the Web Speech API we use. It isn't in lib.dom's standard
 * types and is still vendor-prefixed in most browsers.
 */
type SpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type VoiceInputProps = {
  /** Called with the full transcript so far while the user speaks. */
  onTranscript: (text: string) => void;
  disabled?: boolean;
  className?: string;
};

/**
 * Push-to-talk dictation for the composer. Renders a fallback mic icon when
 * the browser has no Speech Recognition support.
 */
export function VoiceInput({ onTranscript, disabled, className }: VoiceInputProps): JSX.Element | null {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // Transcript of utterances already finalised this session.
  const finalRef = useRef("");

  useEffect(() => {
    setSupported(getRecognitionCtor() !== null);

    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;

    setError(null);
    finalRef.current = "";

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";

    recognition.onresult = (event) => {
      let interim = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) {
          finalRef.current += text;
        } else {
          interim += text;
        }
      }

      onTranscript((finalRef.current + interim).trimStart());
    };

    recognition.onerror = (event) => {
      setError(
        event.error === "not-allowed"
          ? "Microphone access was blocked."
          : "Couldn't hear that — try again."
      );
      setListening(false);
    };

    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setListening(true);
    } catch {
      // start() throws if called while already running — ignore.
    }
  }, [onTranscript]);

  if (!supported) {
    return (
      <button
        aria-label="Dictation not supported"
        className={className ?? "chat-composer__mic"}
        disabled
        title="Microphone dictation not supported in this browser"
        type="button"
      >
        <Mic size={18} />
      </button>
    );
  }

  return (
    <button
      aria-label={listening ? "Stop dictation" : "Dictate a prompt"}
      aria-pressed={listening}
      className={className ? `${className}${listening ? " is-listening" : ""}` : `chat-composer__mic${listening ? " is-listening" : ""}`}
      disabled={disabled}
      title={error ?? (listening ? "Stop dictation" : "Dictate a prompt")}
      type="button"
      onClick={() => (listening ? stop() : start())}
    >
      {listening ? <Square size={13} /> : <Mic size={18} />}
    </button>
  );
}
