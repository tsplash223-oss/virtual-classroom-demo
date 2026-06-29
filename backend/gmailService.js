const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

class GmailServiceError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = "GmailServiceError";
    this.code = code;
    this.details = details;
  }
}

function getGmailConfiguration() {
  const configuration = {
    clientId: process.env.GMAIL_CLIENT_ID,
    clientSecret: process.env.GMAIL_CLIENT_SECRET,
    refreshToken: process.env.GMAIL_REFRESH_TOKEN,
    senderEmail: process.env.GMAIL_SENDER_EMAIL,
  };
  const missingVariables = Object.entries(configuration)
    .filter(([, value]) => !String(value || "").trim())
    .map(([key]) => key);

  if (missingVariables.length) {
    throw new GmailServiceError(
      "Gmail OAuth2 credentials are not configured on the backend.",
      "GMAIL_NOT_CONFIGURED"
    );
  }

  return configuration;
}

function isDemoEmailSimulationEnabled() {
  return process.env.DEMO_EMAIL_SEND_ENABLED !== "true";
}

function sanitizeHeader(value) {
  return String(value).replace(/[\r\n]+/g, " ").trim();
}

function encodeSubject(subject) {
  return `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
}

function encodeBase64Url(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function buildRawMessage({ to, subject, body, senderEmail, attachment }) {
  const headers = [
    `From: Green Light Drivers <${sanitizeHeader(senderEmail)}>`,
    `To: ${sanitizeHeader(to)}`,
    `Subject: ${encodeSubject(sanitizeHeader(subject))}`,
    "MIME-Version: 1.0",
  ];

  let mimeMessage;
  if (attachment) {
    const boundary = `greenlight-${Date.now().toString(36)}`;
    const fileName = sanitizeHeader(attachment.fileName).replace(/["\\]/g, "_");
    mimeMessage = [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      String(body),
      `--${boundary}`,
      `Content-Type: application/pdf; name="${fileName}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${fileName}"`,
      "",
      attachment.data.toString("base64").match(/.{1,76}/g)?.join("\r\n") || "",
      `--${boundary}--`,
    ].join("\r\n");
  } else {
    mimeMessage = [
      ...headers,
      'Content-Type: text/plain; charset="UTF-8"',
      "",
      String(body),
    ].join("\r\n");
  }

  return encodeBase64Url(mimeMessage);
}

async function getOAuthAccessToken(configuration) {
  // OAuth client credentials and refresh tokens must remain backend-only.
  const tokenResponse = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: configuration.clientId,
      client_secret: configuration.clientSecret,
      refresh_token: configuration.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const tokenData = await tokenResponse.json().catch(() => null);

  if (!tokenResponse.ok || !tokenData?.access_token) {
    throw new GmailServiceError(
      "Gmail OAuth2 rejected the configured credentials or refresh token.",
      "GMAIL_AUTH_FAILED",
      tokenData?.error_description || tokenData?.error || null
    );
  }

  return tokenData.access_token;
}

export async function sendGmailMessage({ to, subject, body, attachment = null }) {
  if (isDemoEmailSimulationEnabled()) {
    return {
      simulated: true,
      messageId: `demo-${Date.now()}`,
      threadId: null,
      message: "Demo mode: email simulated, not sent.",
    };
  }

  const configuration = getGmailConfiguration();
  const accessToken = await getOAuthAccessToken(configuration);
  const raw = buildRawMessage({
    to,
    subject,
    body,
    senderEmail: configuration.senderEmail,
    attachment,
  });

  const gmailResponse = await fetch(GMAIL_SEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
  });
  const gmailData = await gmailResponse.json().catch(() => null);

  if (!gmailResponse.ok || !gmailData?.id) {
    throw new GmailServiceError(
      "Gmail API could not send the message.",
      "GMAIL_SEND_FAILED",
      gmailData?.error?.message || gmailData?.error || null
    );
  }

  return {
    messageId: gmailData.id,
    threadId: gmailData.threadId || null,
  };
}
