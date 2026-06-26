import dotenv from "dotenv";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

dotenv.config();

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const redirectUri =
  process.env.GMAIL_OAUTH_REDIRECT_URI ||
  "http://localhost:3000/oauth2callback";

function requireEnvironmentVariable(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`${name} is missing from backend/.env.`);
  }
  return value;
}

function extractAuthorizationCode(value) {
  const trimmedValue = value.trim();
  if (!trimmedValue) return "";

  try {
    const redirectedUrl = new URL(trimmedValue);
    return redirectedUrl.searchParams.get("code") || "";
  } catch {
    return trimmedValue;
  }
}

async function main() {
  const clientId = requireEnvironmentVariable("GMAIL_CLIENT_ID");
  const clientSecret = requireEnvironmentVariable("GMAIL_CLIENT_SECRET");
  const authorizationUrl = new URL(GOOGLE_AUTH_URL);
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_SEND_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
  }).toString();

  console.log("\nGmail OAuth refresh-token helper\n");
  console.log(`Redirect URI: ${redirectUri}`);
  console.log(
    "Make sure this exact redirect URI is allowed for your Google OAuth client."
  );
  console.log("\nOpen this authorization URL in your browser:\n");
  console.log(authorizationUrl.toString());
  console.log(
    "\nAfter approval, copy the code query parameter from the redirected URL."
  );
  console.log("You may paste either the code or the full redirected URL below.\n");

  const readline = createInterface({ input, output });
  const answer = await readline.question("Authorization code: ");
  readline.close();
  const authorizationCode = extractAuthorizationCode(answer);

  if (!authorizationCode) {
    throw new Error("No authorization code was provided.");
  }

  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: authorizationCode,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokenData = await tokenResponse.json().catch(() => null);

  if (!tokenResponse.ok) {
    throw new Error(
      tokenData?.error_description ||
        tokenData?.error ||
        "Google rejected the authorization code."
    );
  }

  if (!tokenData?.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Revoke the app grant if necessary, then run this helper again with prompt=consent."
    );
  }

  console.log("\nRefresh token generated successfully.");
  console.log("Copy it into backend/.env as GMAIL_REFRESH_TOKEN.\n");
  console.log(tokenData.refresh_token);
  console.log("\nThis helper did not write the token to disk. Keep it private.\n");
}

main().catch((error) => {
  console.error(`\nUnable to generate Gmail refresh token: ${error.message}\n`);
  process.exitCode = 1;
});
