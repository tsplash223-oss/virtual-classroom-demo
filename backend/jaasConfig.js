export const VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE = "Production video provider is not configured.";
export const JAAS_DOMAIN = "8x8.vc";

function cleanPathPart(value) {
  return String(value || "").trim().replace(/^\/+|\/+$/g, "");
}

export function getJitsiConfig() {
  const appId = cleanPathPart(process.env.JAAS_APP_ID);
  const keyId = cleanPathPart(process.env.JAAS_KEY_ID);
  const privateKey = String(process.env.JAAS_PRIVATE_KEY || "")
    .trim()
    .replace(/\\n/g, "\n");
  const privateKeyPath = String(process.env.JAAS_PRIVATE_KEY_PATH || "").trim();
  return {
    configured: Boolean(appId && keyId && (privateKey || privateKeyPath)),
    domain: JAAS_DOMAIN,
    appId,
    keyId,
    privateKey,
    privateKeyPath,
  };
}

export function createConfiguredMeetingLink(savedRoomName) {
  const config = getJitsiConfig();
  const roomName = cleanPathPart(savedRoomName);
  if (!config.appId || !roomName) return "";
  return `https://${config.domain}/${config.appId}/${roomName}`;
}

export function createProviderRoomName(savedRoomName) {
  const config = getJitsiConfig();
  const roomName = cleanPathPart(savedRoomName);
  return config.appId && roomName ? `${config.appId}/${roomName}` : "";
}
