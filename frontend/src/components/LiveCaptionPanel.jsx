import { useEffect, useRef, useState } from "react";
import {
  getSupportedLanguages,
  translateText,
} from "../services/translationService";
import {
  removeCommittedInterim,
  splitCompletedCaptionSentences,
} from "../services/captionSegmentation";
import { runTranslationWithRetry } from "../services/translationRetryService";

function LiveCaptionPanel({ initialLanguage = "English", onCaptionChange }) {
  const [language, setLanguage] = useState(initialLanguage);
  const [transcript, setTranscript] = useState("");
  const [translatedCaption, setTranslatedCaption] = useState("");
  const [translationUnavailable, setTranslationUnavailable] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [error, setError] = useState("");

  const recognitionRef = useRef(null);
  const silenceTimeoutRef = useRef(null);
  const segmentBufferRef = useRef("");
  const interimTranscriptRef = useRef("");
  const committedInterimRef = useRef("");
  const autoTranslateRef = useRef(true);
  const languageRef = useRef(initialLanguage);
  const translationQueueRef = useRef(Promise.resolve());
  const pendingTranslationsRef = useRef(0);
  const isMountedRef = useRef(true);

  const supportedLanguages = getSupportedLanguages();

  function translateSegment(sourceText) {
    const text = sourceText.trim();

    if (!text) {
      setError("Speak or enter an instructor transcript before translating.");
      return;
    }

    const targetLanguage = languageRef.current;
    pendingTranslationsRef.current += 1;
    setError("");
    setIsTranslating(true);

    translationQueueRef.current = translationQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        let result;
        let unavailable = false;

        try {
          result = await runTranslationWithRetry(() =>
            translateText(text, targetLanguage)
          );
          result = String(result || "").trim();
          if (!result) {
            result = text;
            unavailable = true;
          }
        } catch {
          result = text;
          unavailable = true;
        }

        if (!isMountedRef.current) return;
        setTranslatedCaption(result);
        setTranslationUnavailable(unavailable);
        onCaptionChange?.({
          language: unavailable ? "English" : targetLanguage,
          requestedLanguage: targetLanguage,
          text: result,
          sourceText: text,
          translationUnavailable: unavailable,
          createdAt: new Date().toISOString(),
        });
      })
      .catch((translationError) => {
        if (isMountedRef.current) setError(translationError.message);
      })
      .finally(() => {
        pendingTranslationsRef.current = Math.max(
          0,
          pendingTranslationsRef.current - 1
        );
        if (isMountedRef.current && pendingTranslationsRef.current === 0) {
          setIsTranslating(false);
        }
      });
  }

  function clearSilenceTimer() {
    if (!silenceTimeoutRef.current) return;
    window.clearTimeout(silenceTimeoutRef.current);
    silenceTimeoutRef.current = null;
  }

  function closeCurrentSegment({ includeInterim = true } = {}) {
    clearSilenceTimer();
    const interimText = includeInterim ? interimTranscriptRef.current.trim() : "";
    const text = [segmentBufferRef.current.trim(), interimText]
      .filter(Boolean)
      .join(" ")
      .trim();

    if (!text) return;
    if (interimText) committedInterimRef.current = interimText;
    segmentBufferRef.current = "";
    interimTranscriptRef.current = "";
    setTranscript("");
    if (autoTranslateRef.current) translateSegment(text);
  }

  function scheduleSilenceClose() {
    clearSilenceTimer();
    silenceTimeoutRef.current = window.setTimeout(closeCurrentSegment, 2000);
  }

  function appendFinalSpeech(finalSpeech) {
    let nextSpeech = finalSpeech.trim();
    const committedInterim = committedInterimRef.current.trim();

    if (committedInterim) {
      nextSpeech = removeCommittedInterim(nextSpeech, committedInterim);
      committedInterimRef.current = "";
    }

    if (!nextSpeech) return;
    const combined = [segmentBufferRef.current.trim(), nextSpeech]
      .filter(Boolean)
      .join(" ");
    const { segments, remainder } = splitCompletedCaptionSentences(combined);

    if (autoTranslateRef.current) {
      segments.forEach(translateSegment);
    }

    segmentBufferRef.current = remainder;
  }

  function startCaptions() {
    if (recognitionRef.current) return;

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Microphone captions are not supported in this browser.");
      return;
    }

    setError("");
    clearSilenceTimer();
    segmentBufferRef.current = "";
    interimTranscriptRef.current = "";
    committedInterimRef.current = "";
    setTranscript("");

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let finalSpeech = "";
      let interimSpeech = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalSpeech += ` ${result[0].transcript}`;
        else interimSpeech += ` ${result[0].transcript}`;
      }

      appendFinalSpeech(finalSpeech);
      interimTranscriptRef.current = interimSpeech.trim();
      setTranscript(
        [segmentBufferRef.current, interimTranscriptRef.current]
          .filter(Boolean)
          .join(" ")
          .trim()
      );
      scheduleSilenceClose();
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError(
          "Microphone permission was denied. Allow microphone access and try again."
        );
      } else {
        setError(`Speech recognition error: ${event.error}.`);
      }

      setIsListening(false);
    };

    recognition.onend = () => {
      closeCurrentSegment();
      recognitionRef.current = null;
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);

    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setError("Unable to start microphone captions. Please try again.");
    }
  }

  function stopCaptions() {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    } else {
      setIsListening(false);
    }
  }

  function handleLanguageChange(event) {
    const nextLanguage = event.target.value;
    languageRef.current = nextLanguage;
    setLanguage(nextLanguage);
    setTranslatedCaption("");
    setTranslationUnavailable(false);
    setError("");
    onCaptionChange?.({ language: nextLanguage, text: "" });
  }

  function handleAutoTranslateChange(event) {
    const isEnabled = event.target.checked;
    autoTranslateRef.current = isEnabled;
    setAutoTranslate(isEnabled);
  }

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      clearSilenceTimer();

      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    };
  }, []);

  function handleManualTranslation() {
    const text = transcript.trim();
    if (!text) return;
    segmentBufferRef.current = "";
    interimTranscriptRef.current = "";
    setTranscript("");
    translateSegment(text);
  }

  return (
    <section className="live-caption-panel">
      <div className="live-caption-heading">
        <div>
          <h2>Live Captions / Translation</h2>
          <p className="small-text">Student selected language</p>
        </div>
        <span
          className={`speech-status ${
            isListening ? "listening" : "not-listening"
          }`}
        >
          {isListening ? "Listening" : "Not Listening"}
        </span>
      </div>

      <label htmlFor="caption-language">Caption Language</label>
      <select
        id="caption-language"
        value={language}
        onChange={handleLanguageChange}
      >
        {supportedLanguages.map((supportedLanguage) => (
          <option key={supportedLanguage}>{supportedLanguage}</option>
        ))}
      </select>

      <div className="live-caption-actions">
        <button
          type="button"
          className="caption-button primary"
          onClick={startCaptions}
          disabled={isListening}
        >
          Start Captions
        </button>
        <button
          type="button"
          className="caption-button secondary"
          onClick={stopCaptions}
          disabled={!isListening}
        >
          Stop Captions
        </button>
      </div>

      <label className="caption-toggle">
        <input
          type="checkbox"
          checked={autoTranslate}
          onChange={handleAutoTranslateChange}
        />
        <span>Auto Translate</span>
      </label>

      <label htmlFor="instructor-transcript">Instructor Transcript</label>
      <textarea
        id="instructor-transcript"
        value={transcript}
        onChange={(event) => {
          segmentBufferRef.current = event.target.value;
          interimTranscriptRef.current = "";
          setTranscript(event.target.value);
        }}
        placeholder="Instructor speech will appear here."
      />

      <button
        type="button"
        className="caption-button manual"
        onClick={handleManualTranslation}
        disabled={!transcript.trim() || isTranslating}
      >
        {isTranslating ? "Translating..." : "Manual Translate"}
      </button>

      {error && (
        <div className="translation-error" role="alert">
          {error}
        </div>
      )}

      <div className="caption-result" aria-live="polite">
        <p className="caption-label">Translated Caption</p>
        <p>{translatedCaption || "Translated speech will appear here."}</p>
        {translationUnavailable && (
          <small className="translation-unavailable-badge">
            Translation temporarily unavailable
          </small>
        )}
      </div>
    </section>
  );
}

export default LiveCaptionPanel;
