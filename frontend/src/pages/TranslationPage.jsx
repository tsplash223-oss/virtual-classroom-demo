import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_INSTRUCTOR_MESSAGE,
  getSupportedLanguages,
  getTranslationModeLabel,
  translateText,
} from "../services/translationService";

function TranslationPage() {
  const [language, setLanguage] = useState("Spanish");
  const [instructorMessage, setInstructorMessage] = useState(
    DEFAULT_INSTRUCTOR_MESSAGE
  );
  const [translatedCaption, setTranslatedCaption] = useState("");
  const [translationError, setTranslationError] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const recognitionRef = useRef(null);

  const supportedLanguages = getSupportedLanguages();
  const translationModeLabel = getTranslationModeLabel();

  async function handleTranslate() {
    try {
      setTranslationError("");
      const translation = await translateText(instructorMessage, language);
      setTranslatedCaption(translation);
    } catch (error) {
      setTranslationError(error.message);
    }
  }

  function getSpeechRecognition() {
    return window.SpeechRecognition || window.webkitSpeechRecognition;
  }

  function startListening() {
    const SpeechRecognition = getSpeechRecognition();

    if (!SpeechRecognition) {
      setSpeechError("Speech recognition is not supported in this browser.");
      return;
    }

    setSpeechError("");

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(" ")
        .trim();

      setInstructorMessage(transcript);
    };

    recognition.onerror = (event) => {
      setSpeechError(`Speech recognition error: ${event.error}`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setIsListening(false);
  }

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;

    async function updateCaption() {
      try {
        setTranslationError("");
        const translation = await translateText(instructorMessage, language);

        if (isCurrent) {
          setTranslatedCaption(translation);
        }
      } catch (error) {
        if (isCurrent) {
          setTranslationError(error.message);
        }
      }
    }

    updateCaption();

    return () => {
      isCurrent = false;
    };
  }, [language]);

  return (
    <div>
      <div className="translation-page-heading">
        <div>
          <h1>Translation Support</h1>
          <p className="small-text">
            Demo translation panel for multilingual online driving classes.
          </p>
        </div>
        <span className="translation-status-badge">{translationModeLabel}</span>
      </div>

      <div className="translation-grid">
        <div className="content-card">
          <h2>Language Settings</h2>

          <label>Student Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {supportedLanguages.map((supportedLanguage) => (
              <option key={supportedLanguage}>{supportedLanguage}</option>
            ))}
          </select>

        </div>

        <div className="content-card">
          <h2>Instructor Speech</h2>

          <label>Instructor Message</label>
          <textarea
            value={instructorMessage}
            onChange={(e) => setInstructorMessage(e.target.value)}
          />

          <div className="speech-controls">
            <button
              type="button"
              className="speech-control-button"
              onClick={startListening}
              disabled={isListening}
            >
              Start Listening
            </button>
            <button
              type="button"
              className="speech-control-button secondary"
              onClick={stopListening}
              disabled={!isListening}
            >
              Stop Listening
            </button>
          </div>

          <div className="speech-status-row">
            <span
              className={
                isListening
                  ? "speech-status listening"
                  : "speech-status not-listening"
              }
            >
              {isListening ? "Listening" : "Not Listening"}
            </span>
          </div>

          {speechError && <div className="translation-error">{speechError}</div>}

          <button className="translation-action" onClick={handleTranslate}>
            Translate
          </button>

          <div className="translated-output">{instructorMessage}</div>
        </div>

        <div className="content-card translated-card">
          <h2>Translated Caption</h2>

          <p className="translated-language">{language}</p>

          {translationError && (
            <div className="translation-error">{translationError}</div>
          )}

          <div className="translated-output">{translatedCaption}</div>
        </div>
      </div>
    </div>
  );
}

export default TranslationPage;
