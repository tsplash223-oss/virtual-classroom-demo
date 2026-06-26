import dotenv from "dotenv";
import { google } from "googleapis";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

dotenv.config();

const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const REDIRECT_URI = "http://localhost:3000/oauth2callback";

function requireEnvironmentVariable(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`${name} is missing from backend/.env.`);
  }
  return value;
}

function extractAuthorizationCode(value) {
  const trimmedValue = value.trim().replace(/^["']|["']$/g, "");
  if (!trimmedValue) return "";

  try {
    const redirectedUrl = new URL(trimmedValue);
    return redirectedUrl.searchParams.get("code")?.trim() || "";
  } catch {
    return trimmedValue;
  }
}

function googleErrorResponse(error) {
  return error?.response?.data || error?.errors || error?.message || error;
}

async function main() {
  const clientId = requireEnvironmentVariable("GMAIL_CLIENT_ID");
  const clientSecret = requireEnvironmentVariable("GMAIL_CLIENT_SECRET");

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    REDIRECT_URI
  );

  const authorizationUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [GMAIL_SEND_SCOPE],
  });

  console.log("\nGmail OAuth refresh-token helper\n");
  console.log(`Redirect URI: ${REDIRECT_URI}`);
  console.log("Use a Google Desktop OAuth client for this helper.");
  console.log("\nOpen this authorization URL in your browser:\n");
  console.log(authorizationUrl);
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

  let tokens;
  try {
    const tokenResult = await oauth2Client.getToken(authorizationCode);
    tokens = tokenResult.tokens;
  } catch (error) {
    console.error("\nGoogle token exchange failed. Full response data:\n");
    console.error(JSON.stringify(googleErrorResponse(error), null, 2));
    throw new Error("Google rejected the authorization code.");
  }

  if (!tokens?.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Revoke the app grant if necessary, then run this helper again with prompt=consent."
    );
  }

  console.log("\nRefresh token generated successfully.");
  console.log("Copy it into backend/.env as GMAIL_REFRESH_TOKEN.\n");
  console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
  console.log("\nThis helper did not write the token to disk. Keep it private.\n");
}

main().catch((error) => {
  console.error(`\nUnable to generate Gmail refresh token: ${error.message}\n`);
  process.exitCode = 1;
});
