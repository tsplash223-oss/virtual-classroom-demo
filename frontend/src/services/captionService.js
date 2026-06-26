import { apiRequest } from "./apiClient";

export function publishCaption(caption) {
  return apiRequest("/api/captions", {
    method: "POST",
    body: JSON.stringify(caption),
  });
}

export function getRoomCaptions(roomName) {
  return apiRequest(`/api/captions/${encodeURIComponent(roomName)}`);
}

export function captionsForLanguage(captions = [], preferredLanguage = "English") {
  const preferred = String(preferredLanguage || "English").toLowerCase();
  const matchingOriginals = new Set(
    captions
      .filter((caption) => String(caption.language).toLowerCase() === preferred)
      .map((caption) => caption.originalText)
  );
  const fallbackOriginals = new Set();

  return captions.flatMap((caption) => {
    const isPreferredTranslation = String(caption.language).toLowerCase() === preferred;
    const isEnglish = preferred === "english" || preferred === "en";

    if (!isPreferredTranslation && !isEnglish && matchingOriginals.has(caption.originalText)) {
      return [];
    }
    if (!isPreferredTranslation && !isEnglish && fallbackOriginals.has(caption.originalText)) {
      return [];
    }
    if (!isPreferredTranslation && !isEnglish) fallbackOriginals.add(caption.originalText);

    return [{
      id: caption.id,
      language: isPreferredTranslation && !caption.translationUnavailable
        ? caption.language
        : "English",
      text: isPreferredTranslation && !isEnglish && !caption.translationUnavailable
        ? caption.translatedText
        : caption.originalText,
      sourceText: null,
      createdAt: caption.createdAt,
      translationPending: !caption.translationUnavailable && !isEnglish && !isPreferredTranslation,
      translationUnavailable: caption.translationUnavailable === true,
    }];
  });
}
