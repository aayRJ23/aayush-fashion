import { useState, useRef, useCallback } from "react";

export default function useVoiceInput({ onResult, onUnsupported, lang = "en-IN" } = {}) {
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);

  const toggleVoice = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (onUnsupported) onUnsupported("Voice input works best in Chrome, Edge, or Safari.");
      return;
    }

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recRef.current = rec;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || "";
      if (transcript && onResult) onResult(transcript.trim());
    };

    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [listening, lang, onResult, onUnsupported]);

  return { listening, toggleVoice };
}
