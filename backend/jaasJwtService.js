import { readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, sign } from "node:crypto";
import {
  createConfiguredMeetingLink,
  createProviderRoomName,
  getJitsiConfig,
  VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE,
} from "./jaasConfig.js";

const backendDirectory = fileURLToPath(new URL(".", import.meta.url));
const TOKEN_LIFETIME_SECONDS = 60 * 60;

function encodeJson(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function resolvePrivateKeyPath(configuredPath) {
  if (isAbsolute(configuredPath)) return configuredPath;
  const fromWorkingDirectory = resolve(process.cwd(), configuredPath);
  try {
    readFileSync(fromWorkingDirectory, "utf8");
    return fromWorkingDirectory;
  } catch {
    return resolve(backendDirectory, configuredPath);
  }
}

function readPrivateKey(config) {
  if (config.privateKey) return config.privateKey;

  try {
    return readFileSync(resolvePrivateKeyPath(config.privateKeyPath), "utf8");
  } catch {
    const error = new Error(VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE);
    error.status = 503;
    throw error;
  }
}

function cleanText(value, fallback, maxLength = 200) {
  return String(value || "").trim().slice(0, maxLength) || fallback;
}

export function createJaasToken({ roomName, displayName, email, userId, role } = {}) {
  const config = getJitsiConfig();
  const savedRoomName = cleanText(roomName, "", 255).replace(/^\/+|\/+$/g, "");
  if (!config.configured || !savedRoomName || savedRoomName.includes("/")) {
    const error = new Error(VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE);
    error.status = config.configured ? 400 : 503;
    throw error;
  }

  const now = Math.floor(Date.now() / 1000);
  const moderator = role === "Admin" || role === "Instructor";
  const headerKeyId = config.keyId.includes("/")
    ? config.keyId
    : `${config.appId}/${config.keyId}`;
  const header = { alg: "RS256", kid: headerKeyId, typ: "JWT" };
  const payload = {
    aud: "jitsi",
    iss: "chat",
    sub: config.appId,
    room: savedRoomName,
    nbf: now - 10,
    exp: now + TOKEN_LIFETIME_SECONDS,
    jti: randomUUID(),
    context: {
      user: {
        id: cleanText(userId, randomUUID()),
        name: cleanText(displayName, "Green Light Classroom User"),
        email: cleanText(email, ""),
        moderator: String(moderator),
      },
      features: {
        livestreaming: moderator ? "true" : "false",
        recording: moderator ? "true" : "false",
        transcription: "false",
        "outbound-call": "false",
      },
    },
  };

  const signingInput = `${encodeJson(header)}.${encodeJson(payload)}`;
  const signature = sign("RSA-SHA256", Buffer.from(signingInput), readPrivateKey(config));
  return {
    jwt: `${signingInput}.${signature.toString("base64url")}`,
    domain: config.domain,
    roomName: createProviderRoomName(savedRoomName),
    meetingLink: createConfiguredMeetingLink(savedRoomName),
    expiresAt: new Date((now + TOKEN_LIFETIME_SECONDS) * 1000).toISOString(),
  };
}
