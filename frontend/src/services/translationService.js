import { languageOptions } from "../data/demoData";
import { API_BASE_URL } from "./apiClient";

const DEFAULT_INSTRUCTOR_MESSAGE =
  "Today we will discuss safe driving behavior and DUI prevention.";

const TRANSLATION_MODE = "backend";
const BACKEND_TRANSLATION_URL = `${API_BASE_URL}/api/translate`;

const demoTranslations = {
  English: DEFAULT_INSTRUCTOR_MESSAGE,
  Spanish: "Hoy hablaremos sobre conducción segura y prevención de DUI.",
  French:
    "Aujourd'hui, nous discuterons de la conduite sécuritaire et de la prévention des DUI.",
  Arabic: "سنناقش اليوم القيادة الآمنة والوقاية من مخالفات القيادة تحت التأثير.",
  Portuguese: "Hoje discutiremos direção segura e prevenção de DUI.",
  Yoruba: "Loni a yoo jiroro lori iwakọ ailewu ati idena DUI.",
};

export function getSupportedLanguages() {
  return languageOptions;
}

export function getTranslationModeLabel() {
  if (TRANSLATION_MODE === "backend") {
    return "Backend Translation Mode";
  }

  if (TRANSLATION_MODE === "real") {
    return "Real API Mode Ready";
  }

  return "Demo Translation Mode";
}

export async function demoTranslateText(text, language) {
  const sourceText = text.trim() || DEFAULT_INSTRUCTOR_MESSAGE;

  if (sourceText !== DEFAULT_INSTRUCTOR_MESSAGE && language === "English") {
    return sourceText;
  }

  return demoTranslations[language] || sourceText;
}

export async function backendTranslateText(text, language) {
  const sourceText = text.trim() || DEFAULT_INSTRUCTOR_MESSAGE;

  // Google Cloud Translation API must not be called directly from React.
  // React calls this backend endpoint, and the backend will later call Google
  // with server-side credentials. Never expose Google API keys in frontend code.
  let response;

  try {
    response = await fetch(BACKEND_TRANSLATION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: sourceText,
        targetLanguage: language,
      }),
    });
  } catch {
    throw new Error(
      "Translation backend is not running. Start the backend with npm run dev, then try again."
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      errorData?.details ||
        errorData?.error ||
        "Translation backend could not translate that message. Please try again."
    );
  }

  const data = await response.json();
  return data.translatedText || sourceText;
}

export async function realTranslateText(text, language) {
  return backendTranslateText(text, language);
}

export async function translateText(text, language) {
  if (TRANSLATION_MODE === "backend" || TRANSLATION_MODE === "real") {
    return backendTranslateText(text, language);
  }

  return demoTranslateText(text, language);
}

export { DEFAULT_INSTRUCTOR_MESSAGE, TRANSLATION_MODE };
