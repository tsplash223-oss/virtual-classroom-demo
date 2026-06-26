import {
  ensureVideoSettings,
  getJoinAvailability,
  startClassroomSession,
} from "./videoProviderService";
import { apiRequest } from "./apiClient";

const MANAGEMENT_SESSIONS_STORAGE_KEY = "greenLightDrivers.managementSessions";
function normalizeSession(session) {
  return ensureVideoSettings(session);
}

function readSessions() {
  const storedSessions = localStorage.getItem(MANAGEMENT_SESSIONS_STORAGE_KEY);
  const sessions = storedSessions ? JSON.parse(storedSessions) : [];
  const normalized = sessions.map(normalizeSession);
  if (JSON.stringify(sessions) !== JSON.stringify(normalized)) writeSessions(normalized);
  return normalized;
}

function writeSessions(sessions) {
  localStorage.setItem(MANAGEMENT_SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  return sessions;
}

export function getManagementSessions() {
  return readSessions();
}

export async function createManagementSession(session) {
  const sessions = readSessions();
  const normalized = normalizeSession(session);
  const config = await apiRequest("/api/jaas/config");
  const configuredSession = {
    ...normalized,
    meetingLink: `https://${config.domain}/${config.appId}/${normalized.roomName}`,
  };
  return writeSessions([...sessions, configuredSession]);
}

export function canRoleViewManagementSession(role, session) {
  if (role === "Admin") return true;
  if (role === "Instructor") return session.meetingType === "Instructor Training";
  if (role === "Staff") return session.meetingType !== "Instructor Training";
  return false;
}

export function getManagementSessionJoinDetails(session = {}) {
  const videoSession = startClassroomSession(normalizeSession(session));
  return { ...videoSession, ...getJoinAvailability(videoSession.classData) };
}

export async function joinManagementSession(session, { openEarly = false, role = "Staff" } = {}) {
  const details = getManagementSessionJoinDetails(session);
  const availability = getJoinAvailability(details.classData, new Date(), openEarly);
  if (!availability.isOpen) {
    window.alert(availability.message);
    return { ...details, ...availability };
  }

  const meetingWindow = window.open("", "_blank");
  try {
    const credentials = await apiRequest("/api/jaas/token", {
      method: "POST",
      body: JSON.stringify({
        roomName: details.savedRoomName,
        displayName: `${role} User`,
        role,
      }),
    });
    const authenticatedLink = new URL(credentials.meetingLink);
    authenticatedLink.searchParams.set("jwt", credentials.jwt);
    if (meetingWindow) {
      meetingWindow.opener = null;
      meetingWindow.location.replace(authenticatedLink.toString());
    }
  } catch (error) {
    meetingWindow?.close();
    window.alert(error.message);
    return { ...details, ...availability, isOpen: false, message: error.message };
  }
  return { ...details, ...availability };
}

export function deleteManagementSession(id) {
  const sessions = readSessions();
  return writeSessions(sessions.filter((session) => session.id !== id));
}

export function saveManagementSessions(sessions) {
  return writeSessions(sessions.map(normalizeSession));
}
