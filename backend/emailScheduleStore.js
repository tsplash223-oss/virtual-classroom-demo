import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const scheduleFile =
  process.env.EMAIL_SCHEDULE_FILE ||
  path.join(moduleDirectory, "data", "emailSchedules.json");
const EMAIL_KINDS = ["reminder", "startingSoon"];

let mutationQueue = Promise.resolve();

function requestError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function normalizeAssignmentId(value) {
  const id = String(value ?? "").trim();
  if (!id) throw requestError("assignmentId is required.");
  return id;
}

export function parseScheduleDate(value, { date, time } = {}) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }

  let candidate = String(value ?? "").trim();
  if (!candidate && date) {
    const dateText = String(date).trim();
    candidate = /\s+at\s+|T\d{1,2}:\d{2}/i.test(dateText)
      ? dateText
      : `${dateText}T${String(time || "00:00").trim()}`;
  }
  if (!candidate) return null;

  candidate = candidate
    .replace(/\s+at\s+/i, "T")
    .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})$/, "$1T$2");

  const parsed = new Date(candidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function eventFromValue(value, existing, rawValue = value) {
  if (existing?.status === "Sent") return existing;
  const parsed = parseScheduleDate(value);
  if (!parsed) {
    console.error("Invalid schedule date", { value: rawValue ?? null });
    return {
      scheduledFor: rawValue ?? null,
      sendAt: rawValue ?? null,
      status: "Invalid schedule date",
      sentAt: null,
      error: "Invalid schedule date",
    };
  }
  const sendAt = parsed.toISOString();
  return {
    scheduledFor: sendAt,
    sendAt,
    status: "Scheduled",
    sentAt: null,
    error: null,
  };
}

async function readScheduleFile() {
  try {
    const contents = await readFile(scheduleFile, "utf8");
    const schedules = JSON.parse(contents);
    return Array.isArray(schedules) ? schedules : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function writeScheduleFile(schedules) {
  await mkdir(path.dirname(scheduleFile), { recursive: true });
  const temporaryFile = `${scheduleFile}.${process.pid}.tmp`;
  await writeFile(temporaryFile, `${JSON.stringify(schedules, null, 2)}\n`, "utf8");
  await rename(temporaryFile, scheduleFile);
}

function mutateSchedules(mutator) {
  const operation = mutationQueue.then(async () => {
    const schedules = await readScheduleFile();
    const result = await mutator(schedules);
    await writeScheduleFile(schedules);
    return result;
  });
  mutationQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function classStartFromInput(input, payload) {
  return parseScheduleDate(
    input.classStartTime || payload.classStartTime,
    { date: input.classDate || payload.classDate, time: input.classTime || payload.classTime }
  );
}

function requestedEventValue(input, kind, classStart) {
  if (input.emailType === kind && Object.hasOwn(input, "scheduledSendAt")) {
    return { value: input.scheduledSendAt, raw: input.scheduledSendAt };
  }

  const fields = kind === "reminder"
    ? ["reminderSendAt", "reminderScheduledFor"]
    : ["startingSoonSendAt", "startingSoonScheduledFor"];
  for (const field of fields) {
    if (Object.hasOwn(input, field) && input[field]) {
      return { value: input[field], raw: input[field] };
    }
  }

  if (classStart) {
    const offset = kind === "reminder" ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000;
    return { value: new Date(classStart.getTime() - offset), raw: null };
  }
  return { value: null, raw: input.classStartTime || `${input.classDate || ""} at ${input.classTime || ""}`.trim() };
}

export async function listEmailSchedules() {
  await mutationQueue;
  return readScheduleFile();
}

export async function upsertEmailSchedule(input = {}) {
  const assignmentId = normalizeAssignmentId(input.assignmentId);

  return mutateSchedules((schedules) => {
    const index = schedules.findIndex((item) => String(item.assignmentId) === assignmentId);
    const existing = index >= 0 ? schedules[index] : null;
    const payload = { ...(existing?.payload || {}), ...(input.payload || {}) };
    const classStart = classStartFromInput(input, payload);
    const now = new Date().toISOString();
    const schedule = {
      ...existing,
      id: existing?.id || assignmentId,
      assignmentId,
      studentId: input.studentId ?? existing?.studentId ?? null,
      classId: input.classId ?? existing?.classId ?? null,
      recipient: String(input.recipient || existing?.recipient || "").trim(),
      studentName:
        input.studentName || existing?.studentName || payload.name ||
        `${payload.firstName || ""} ${payload.lastName || ""}`.trim() || "Student",
      payload,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(schedule.recipient)) {
      throw requestError("A valid recipient email is required.");
    }

    for (const kind of EMAIL_KINDS) {
      if (input.emailType && input.emailType !== kind) {
        if (existing?.[kind]) schedule[kind] = existing[kind];
        continue;
      }
      const requested = requestedEventValue(input, kind, classStart);
      schedule[kind] = eventFromValue(
        requested.value,
        input.emailType === kind ? null : existing?.[kind],
        requested.raw
      );
    }

    if (index >= 0) schedules[index] = schedule;
    else schedules.push(schedule);
    return schedule;
  });
}

export async function patchEmailSchedule(idValue, input = {}) {
  const id = normalizeAssignmentId(idValue);
  return mutateSchedules((schedules) => {
    const schedule = schedules.find(
      (item) => String(item.id) === id || String(item.assignmentId) === id
    );
    if (!schedule) return null;

    const kind = input.emailType || input.kind;
    if (kind && !EMAIL_KINDS.includes(kind)) throw requestError("Unknown scheduled email kind.");
    if (kind) {
      if (Object.hasOwn(input, "scheduledSendAt") || Object.hasOwn(input, "sendAt")) {
        const value = input.scheduledSendAt ?? input.sendAt;
        schedule[kind] = eventFromValue(value, schedule[kind], value);
      }
      if (input.status) schedule[kind] = { ...(schedule[kind] || {}), status: input.status };
    }
    if (input.recipient) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.recipient)) {
        throw requestError("A valid recipient email is required.");
      }
      schedule.recipient = input.recipient.trim();
    }
    schedule.updatedAt = new Date().toISOString();
    return schedule;
  });
}

export async function deleteEmailSchedule(assignmentIdValue) {
  const assignmentId = normalizeAssignmentId(assignmentIdValue);
  return mutateSchedules((schedules) => {
    const index = schedules.findIndex(
      (item) => String(item.assignmentId) === assignmentId || String(item.id) === assignmentId
    );
    if (index < 0) return false;
    schedules.splice(index, 1);
    return true;
  });
}

export async function clearEmailSchedules() {
  return mutateSchedules((schedules) => {
    const deleted = schedules.length;
    schedules.splice(0, schedules.length);
    return deleted;
  });
}

export async function updateScheduleEvent(
  assignmentIdValue,
  kind,
  updates,
  { requireScheduled = false } = {}
) {
  const assignmentId = normalizeAssignmentId(assignmentIdValue);
  if (!EMAIL_KINDS.includes(kind)) throw requestError("Unknown scheduled email kind.");

  return mutateSchedules((schedules) => {
    const schedule = schedules.find((item) => String(item.assignmentId) === assignmentId);
    if (!schedule) return null;
    if (requireScheduled && schedule[kind]?.status !== "Scheduled") return null;
    schedule[kind] = { ...(schedule[kind] || {}), ...updates };
    schedule.updatedAt = new Date().toISOString();
    return schedule;
  });
}

export async function updateSchedulePayload(assignmentIdValue, updates = {}) {
  const assignmentId = normalizeAssignmentId(assignmentIdValue);
  return mutateSchedules((schedules) => {
    const schedule = schedules.find(
      (item) => String(item.assignmentId) === assignmentId
    );
    if (!schedule) return null;
    schedule.payload = { ...(schedule.payload || {}), ...updates };
    schedule.updatedAt = new Date().toISOString();
    return schedule;
  });
}
