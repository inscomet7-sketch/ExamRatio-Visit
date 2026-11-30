import { useCallback, useEffect, useRef, useState } from 'react';
import { getLocaleCode } from '../data/i18n.ts';
import type { Language } from '../types/exam.ts';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`(.*?)`/g, '$1')
    .replace(/[#*_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useVoiceAssistant(lang: Language) {
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string>('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const sttSupported = typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onTranscript: (text: string, isFinal: boolean) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError('Voice input is not supported in this browser.');
        return;
      }

      setVoiceError('');
      stopListening();

      try {
        const recognition = new Ctor();
        recognition.lang = getLocaleCode(lang);
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          let combined = '';
          let hasFinal = false;
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res?.[0]?.transcript) {
              combined += res[0].transcript;
            }
            if (res?.isFinal) {
              hasFinal = true;
            }
          }
          if (combined.trim()) {
            onTranscript(combined.trim(), hasFinal);
          }
        };

        recognition.onerror = (event) => {
          if (event.error !== 'aborted' && event.error !== 'no-speech') {
            setVoiceError(
              event.error === 'not-allowed'
                ? 'Microphone permission denied. Allow mic access to use voice input.'
                : 'Voice recognition could not capture audio. Please try again.'
            );
          }
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognition.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
      } catch {
        setIsListening(false);
        setVoiceError('Could not start voice input.');
      }
    },
    [lang, stopListening]
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingMessageId(null);
  }, []);

  const toggleSpeakMessage = useCallback(
    (messageId: string, rawText: string) => {
      if (!ttsSupported) {
        setVoiceError('Audio playback is not supported in this browser.');
        return;
      }

      if (speakingMessageId === messageId) {
        stopSpeaking();
        return;
      }

      setVoiceError('');
      try {
        window.speechSynthesis.cancel();
        const cleaned = cleanTextForSpeech(rawText);
        if (!cleaned) return;

        const utterance = new SpeechSynthesisUtterance(cleaned);
        const targetLocale = getLocaleCode(lang);
        utterance.lang = targetLocale;
        utterance.rate = 0.98;

        const voices = window.speechSynthesis.getVoices();
        const exactVoice =
          voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(lang));
        if (exactVoice) {
          utterance.voice = exactVoice;
        }

        utterance.onend = () => setSpeakingMessageId(null);
        utterance.onerror = () => setSpeakingMessageId(null);

        setSpeakingMessageId(messageId);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeakingMessageId(null);
        setVoiceError('Unable to play voice explanation.');
      }
    },
    [lang, speakingMessageId, stopSpeaking, ttsSupported]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    sttSupported,
    ttsSupported,
    isListening,
    speakingMessageId,
    voiceError,
    clearVoiceError: () => setVoiceError(''),
    startListening,
    stopListening,
    toggleSpeakMessage,
    stopSpeaking,
  };
}
