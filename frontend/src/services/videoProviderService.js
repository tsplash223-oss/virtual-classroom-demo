import { apiRequest } from "./apiClient";

export const VIDEO_PROVIDER = "jitsi";
export const CLASSROOM_CLOSED_MESSAGE = "Classroom opens 30 minutes before the scheduled start time.";
export const CLASSROOM_MISSING_ROOM_MESSAGE = "This class does not have a saved meeting room.";
export const VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE = "Demo video provider is using a local Jitsi room.";
export const JOIN_WINDOW_MINUTES = 30;

let backendVideoStatus = null;

function cleanDomain(value) {
  return String(value || "").trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function cleanPathPart(value) {
  return String(value || "").trim().replace(/^\/+|\/+$/g, "");
}

export function getJitsiConfig() {
  const domain = cleanDomain(import.meta.env?.VITE_JITSI_DOMAIN || "meet.jit.si");
  const appId = cleanPathPart(import.meta.env?.VITE_JAAS_APP_ID);
  const configured = backendVideoStatus
    ? backendVideoStatus.configured === true
    : Boolean(domain === "8x8.vc" && appId);
  return {
    configured: configured || domain === "meet.jit.si",
    demoMode: !configured && domain === "meet.jit.si",
    domain,
    appId,
  };
}

export function setBackendVideoStatus(status) {
  backendVideoStatus = status
    ? {
        configured: status.configured === true,
        provider: status.provider || "jaas",
      }
    : null;
}

export async function getBackendVideoStatus() {
  const status = await apiRequest("/api/video/status");
  setBackendVideoStatus(status);
  return backendVideoStatus;
}

export function getJitsiDomain() {
  return getJitsiConfig().domain;
}

function slug(value, fallback = "session") {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || fallback;
}

export function getSessionStartTime(session = {}) {
  const direct = String(session.startTime || "").trim();
  const combined = session.date && session.time ? `${session.date}T${session.time}` : session.date;
  const value = direct || combined;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getJoinOpenTime(session = {}) {
  if (session.joinOpenTime) {
    const saved = new Date(session.joinOpenTime);
    if (!Number.isNaN(saved.getTime())) return saved;
  }
  const start = getSessionStartTime(session);
  return start ? new Date(start.getTime() - JOIN_WINDOW_MINUTES * 60 * 1000) : null;
}

export function generateRoomName(session = {}) {
  if (session.roomName) return session.roomName;
  const course = slug(session.courseType || session.courseName, "course");
  const className = slug(session.className || session.title, "class");
  const createdAt = new Date(session.createdAt || "").getTime();
  const numericId = Number(session.id);
  const timestamp = Number.isFinite(createdAt)
    ? createdAt
    : Number.isFinite(numericId) && numericId > 0
      ? numericId
      : Date.now();
  return `greenlight-${course}-${className}-${timestamp}`;
}

export function createMeetingLink(session = {}, providerConfig = {}) {
  const existingLink = String(session.meetingLink || "").trim();
  const roomName = cleanPathPart(session.roomName);
  const domain = cleanDomain(providerConfig.domain);
  const appId = cleanPathPart(providerConfig.appId);
  if (!roomName || !domain) return existingLink;
  if (domain === "meet.jit.si" || providerConfig.demoMode) {
    return `https://${domain}/${roomName}`;
  }
  return appId ? `https://${domain}/${appId}/${roomName}` : existingLink;
}

export function ensureVideoSettings(session = {}, providerConfig = {}) {
  const roomName = session.roomName || generateRoomName(session);
  const joinOpenTime = getJoinOpenTime(session)?.toISOString() || "";
  return {
    ...session,
    videoProvider: VIDEO_PROVIDER,
    roomName,
    meetingLink: createMeetingLink({ ...session, roomName }, providerConfig),
    joinMode: "embedded",
    joinOpenTime,
  };
}

export function createClassVideoSettings(classData = {}, providerConfig = {}) {
  return ensureVideoSettings(classData, providerConfig);
}

export function getJoinAvailability(session = {}, now = new Date(), allowEarly = false) {
  if (["Ended", "Completed"].includes(session.status)) {
    return { isOpen: false, joinOpenTime: "", message: "This class has ended." };
  }
  const config = getJitsiConfig();
  if (!config.configured) {
    return { isOpen: false, joinOpenTime: "", message: VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE };
  }

  const joinOpenTime = getJoinOpenTime(session);
  const hasSavedRoom = Boolean(session.roomName && session.meetingLink);
  const isOpen = hasSavedRoom && (
    session.status === "Live" ||
    allowEarly ||
    !joinOpenTime ||
    now.getTime() >= joinOpenTime.getTime()
  );
  return {
    isOpen,
    joinOpenTime: joinOpenTime?.toISOString() || "",
    message: isOpen ? "" : hasSavedRoom ? CLASSROOM_CLOSED_MESSAGE : CLASSROOM_MISSING_ROOM_MESSAGE,
  };
}

export function getJoinLink(session = {}) {
  return session.meetingLink || "";
}

export function startClassroomSession(classData = {}) {
  const config = getJitsiConfig();
  const savedRoomName = cleanPathPart(classData.roomName);
  const meetingLink = String(classData.meetingLink || "").trim();
  let providerRoomName = "";
  let linkMatchesSavedRoom = false;

  try {
    if (meetingLink) {
      const parsedMeetingLink = new URL(meetingLink);
      providerRoomName = decodeURIComponent(parsedMeetingLink.pathname.replace(/^\/+|\/+$/g, ""));
      const pathParts = providerRoomName.split("/");
      linkMatchesSavedRoom = (
        parsedMeetingLink.hostname === config.domain &&
        (
          (config.demoMode && pathParts.at(-1) === savedRoomName) ||
          (pathParts.length === 2 && pathParts[1] === savedRoomName)
        )
      );
    }
  } catch {
    // Availability below reports a missing/invalid saved meeting link.
  }

  const isAvailable = Boolean(config.configured && savedRoomName && meetingLink && linkMatchesSavedRoom);
  return {
    provider: VIDEO_PROVIDER,
    providerLabel: config.demoMode ? "Jitsi demo room" : "Jitsi as a Service",
    joinLink: meetingLink,
    joinMode: classData.joinMode || "embedded",
    savedRoomName,
    roomName: config.demoMode ? savedRoomName : providerRoomName,
    domain: config.domain,
    demoMode: config.demoMode === true,
    isAvailable,
    message: config.configured ? CLASSROOM_MISSING_ROOM_MESSAGE : VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE,
    classData,
  };
}
