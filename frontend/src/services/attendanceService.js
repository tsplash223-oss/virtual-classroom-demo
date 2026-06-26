import { apiRequest, isLocalModeResponse } from "./apiClient";
import { markLocalDataMode } from "./localDataService";

const ATTENDANCE_STORAGE_KEY = "greenLightDrivers.attendance";

function normalizeRecord(value, assignmentId) {
  if (!value) return null;
  if (typeof value === "string") {
    return { assignmentId, attendanceStatus: value, checkInTime: null };
  }
  return {
    ...value,
    assignmentId: value.assignmentId ?? assignmentId,
    attendanceStatus: value.attendanceStatus || value.status || "Not checked in",
    checkInTime: value.checkInTime || null,
  };
}

function normalizeAttendance(value) {
  if (Array.isArray(value)) {
    return Object.fromEntries(
      value.map((record) => [String(record.assignmentId), normalizeRecord(record, record.assignmentId)])
    );
  }
  return Object.fromEntries(
    Object.entries(value || {}).map(([assignmentId, record]) => [
      String(assignmentId),
      normalizeRecord(record, assignmentId),
    ])
  );
}

function readAttendance() {
  try {
    return normalizeAttendance(JSON.parse(localStorage.getItem(ATTENDANCE_STORAGE_KEY) || "{}"));
  } catch {
    return {};
  }
}

function writeAttendance(attendance) {
  const normalized = normalizeAttendance(attendance);
  localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function getAttendance() {
  return readAttendance();
}

export async function loadAttendance() {
  try {
    const response = await apiRequest("/attendance");
    if (isLocalModeResponse(response)) {
      markLocalDataMode();
      return readAttendance();
    }
    return writeAttendance(response);
  } catch {
    markLocalDataMode();
    return readAttendance();
  }
}

export function saveAttendance(attendance) {
  return writeAttendance(attendance);
}

export async function persistAttendanceRecord(record) {
  const normalized = normalizeRecord(record, record.assignmentId);
  try {
    const response = await apiRequest(`/attendance/${normalized.assignmentId}`, {
      method: "PUT",
      body: JSON.stringify(normalized),
    });
    if (isLocalModeResponse(response)) markLocalDataMode();
    return isLocalModeResponse(response) ? normalized : normalizeRecord(response, normalized.assignmentId);
  } catch {
    markLocalDataMode();
    return normalized;
  }
}

export async function checkIn({ assignmentId, studentId, classId }) {
  const storedAttendance = readAttendance();
  const current = storedAttendance[String(assignmentId)] || Object.values(storedAttendance).find(
    (record) => String(record.studentId) === String(studentId) && String(record.classId) === String(classId)
  );
  if (current?.checkInTime) return current;

  const localRecord = {
    assignmentId,
    studentId,
    classId,
    checkInTime: new Date().toISOString(),
    attendanceStatus: "Present",
  };

  try {
    const response = await apiRequest("/attendance/check-in", {
      method: "POST",
      body: JSON.stringify({ studentId, classId, assignmentId }),
    });
    const record = isLocalModeResponse(response)
      ? localRecord
      : normalizeRecord(response, assignmentId);
    if (isLocalModeResponse(response)) markLocalDataMode();
    writeAttendance({ ...readAttendance(), [String(assignmentId)]: record });
    return record;
  } catch {
    markLocalDataMode();
    writeAttendance({ ...readAttendance(), [String(assignmentId)]: localRecord });
    return localRecord;
  }
}

export function attendanceStatus(record) {
  return normalizeRecord(record, null)?.attendanceStatus || "Not checked in";
}

export function attendanceCheckInTime(record) {
  return normalizeRecord(record, null)?.checkInTime || null;
}
