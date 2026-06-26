const captionsByRoom = new Map();
const MAX_CAPTIONS_PER_ROOM = 500;

function cleanRequiredText(value) {
  return String(value ?? "").trim();
}

export function registerCaptionRoutes(app) {
  app.post("/api/captions", (req, res) => {
    const roomName = cleanRequiredText(req.body?.roomName);
    const originalText = cleanRequiredText(req.body?.originalText);
    const language = cleanRequiredText(req.body?.language);
    const translatedText = cleanRequiredText(req.body?.translatedText);

    if (!roomName || !originalText || !language || !translatedText) {
      return res.status(400).json({
        error: "roomName, originalText, language, and translatedText are required.",
      });
    }

    const caption = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      roomName,
      classId: req.body?.classId ?? null,
      originalText,
      language,
      translatedText,
      requestedLanguage: cleanRequiredText(req.body?.requestedLanguage) || language,
      translationUnavailable: req.body?.translationUnavailable === true,
      createdAt: new Date().toISOString(),
    };

    const history = captionsByRoom.get(roomName) || [];
    history.push(caption);
    captionsByRoom.set(roomName, history.slice(-MAX_CAPTIONS_PER_ROOM));

    // Production persistence will move this room history to PostgreSQL.
    return res.status(201).json(caption);
  });

  app.get("/api/captions/:roomName", (req, res) => {
    const roomName = cleanRequiredText(req.params.roomName);
    if (!roomName) return res.status(400).json({ error: "roomName is required." });

    // Production reads will come from PostgreSQL once the caption table is added.
    return res.json(captionsByRoom.get(roomName) || []);
  });
}
