import dotenv from "dotenv";

dotenv.config();

import cors from "cors";
import express from "express";

const { registerDataRoutes } = await import("./dataRoutes.js");
const { registerEmailRoutes } = await import("./emailRoutes.js");
const { registerCaptionRoutes } = await import("./captionRoutes.js");
const { registerJaasRoutes } = await import("./jaasRoutes.js");
const { startEmailScheduler } = await import("./emailScheduler.js");
const { checkDatabaseConnection } = await import("./db.js");

const app = express();
const PORT = process.env.PORT || 5000;
const GOOGLE_TRANSLATE_URL =
  "https://translation.googleapis.com/language/translate/v2";
const gmailEnvironmentVariables = [
  "GMAIL_CLIENT_ID",
  "GMAIL_CLIENT_SECRET",
  "GMAIL_REFRESH_TOKEN",
  "DEMO_EMAIL_SEND_ENABLED",
];

const languageCodeMap = {
  English: "en",
  Spanish: "es",
  French: "fr",
  Arabic: "ar",
  Portuguese: "pt",
  Yoruba: "yo",
  Hindi: "hi",
  Chinese: "zh-CN",
  Russian: "ru",
  Korean: "ko",
  Tagalog: "tl",
  Vietnamese: "vi",
  Igbo: "ig",
  Hausa: "ha",
  German: "de",
  Dutch: "nl",
  Italian: "it",
  Greek: "el",
  Twi: "tw",
  Polish: "pl",
  Japanese: "ja",
  Punjabi: "pa",
  Swahili: "sw",
  Malayalam: "ml",
  Hmong: "hmn",
};

const languageNameLookup = Object.fromEntries(
  Object.entries(languageCodeMap).map(([language, code]) => [
    language.toLowerCase(),
    code,
  ])
);

const languageCodeLookup = Object.fromEntries(
  Object.values(languageCodeMap).map((code) => [code.toLowerCase(), code])
);

app.use(cors());
app.use(express.json({ limit: "15mb" }));

const startupDatabaseStatus = await checkDatabaseConnection();
console.info(`DATABASE_URL loaded: ${startupDatabaseStatus.databaseConfigured ? "yes" : "no"}`);
console.info(`Database connected: ${startupDatabaseStatus.databaseConnected ? "yes" : "no"}`);
for (const variableName of gmailEnvironmentVariables) {
  const isLoaded = Boolean(String(process.env[variableName] || "").trim());
  console.info(`${variableName} loaded: ${isLoaded ? "yes" : "no"}`);
}

registerDataRoutes(app);
registerEmailRoutes(app);
registerCaptionRoutes(app);
registerJaasRoutes(app);

if (!startupDatabaseStatus.databaseConfigured) {
  console.info("DATABASE_URL not configured. Running in local mode.");
}

app.get("/health", async (req, res) => {
  const databaseStatus = await checkDatabaseConnection();
  res.json({
    status: "ok",
    service: "greenlight-translation-backend",
    ...databaseStatus,
  });
});

app.post("/api/translate", async (req, res) => {
  const { text, targetLanguage } = req.body;
  const trimmedTargetLanguage = String(targetLanguage ?? "").trim();

  if (!text || !trimmedTargetLanguage) {
    return res.status(400).json({
      error: "Both text and targetLanguage are required.",
    });
  }

  const apiKey = process.env.GOOGLE_TRANSLATION_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Google Translation API key is not configured on the backend.",
    });
  }

  const normalizedTargetLanguage = trimmedTargetLanguage.toLowerCase();
  const targetCode =
    languageNameLookup[normalizedTargetLanguage] ||
    languageCodeLookup[normalizedTargetLanguage];

  console.info("Incoming targetLanguage:", targetLanguage);
  console.info("Resolved targetCode:", targetCode || null);

  if (!targetCode) {
    return res.status(400).json({
      error: "Unsupported target language. Please choose another language.",
      supportedLanguages: Object.keys(languageCodeMap),
    });
  }

  try {
    const url = new URL(GOOGLE_TRANSLATE_URL);
    url.searchParams.set("key", apiKey);

    const googleResponse = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        q: text,
        target: targetCode,
        format: "text",
      }),
    });

    const googleData = await googleResponse.json().catch(() => null);

    console.info("Google Translation API response", {
      status: googleResponse.status,
      body: googleData,
    });

    if (!googleResponse.ok) {
      console.error("Google Translation API failed", {
        status: googleResponse.status,
        error: googleData?.error?.message,
      });

      return res.status(502).json({
        error: "Google Translation API call failed.",
        details: googleData?.error?.message || "No error details returned.",
      });
    }

    const translation = googleData?.data?.translations?.[0];

    if (!translation?.translatedText) {
      console.error("Google Translation API returned an unexpected response", {
        status: googleResponse.status,
      });

      return res.status(502).json({
        error: "Google Translation API returned an unexpected response.",
      });
    }

    return res.json({
      translatedText: translation.translatedText,
      detectedLanguage: translation.detectedSourceLanguage || null,
      mode: "google-cloud",
    });
  } catch (error) {
    console.error("Google Translation API request error", error);

    return res.status(502).json({
      error: "Unable to reach Google Translation API.",
    });
  }
});

app.use((error, req, res, next) => {
  console.error("Backend request failed", error);

  if (error.status) {
    return res.status(error.status).json({ error: error.message });
  }

  if (["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"].includes(error.code)) {
    return res.status(503).json({ error: "Database is unavailable." });
  }

  if (error.code === "23505") {
    return res.status(409).json({
      error: "That record already exists.",
    });
  }

  if (error.code === "23503") {
    return res.status(400).json({
      error: "The selected student or class does not exist.",
    });
  }

  if (error.code === "22P02" || error.code === "22007") {
    return res.status(400).json({ error: "Invalid data format." });
  }

  return res.status(500).json({ error: "Unexpected backend error." });
});

app.listen(PORT, () => {
  console.log(`Translation backend running on http://localhost:${PORT}`);
  startEmailScheduler();
});
