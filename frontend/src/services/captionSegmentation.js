export function splitCompletedCaptionSentences(text) {
  const value = String(text || "");
  const segments = [];
  const sentencePattern = /[^.!?]*[.!?]+/g;
  let match;
  let consumedLength = 0;

  while ((match = sentencePattern.exec(value)) !== null) {
    const segment = match[0].trim();
    consumedLength = sentencePattern.lastIndex;
    if (segment) segments.push(segment);
  }

  return {
    segments,
    remainder: value.slice(consumedLength).trim(),
  };
}

export function removeCommittedInterim(finalSpeech, committedInterim) {
  const finalText = String(finalSpeech || "").trim();
  const committedText = String(committedInterim || "").trim();
  if (!committedText || !finalText.startsWith(committedText)) return finalText;

  const remainder = finalText.slice(committedText.length).trim();
  return /^[.!?]+$/.test(remainder) ? "" : remainder;
}
