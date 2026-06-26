import { apiRequest, isLocalModeResponse } from "./apiClient";
import { sampleClasses } from "../data/demoData";
import {
  LOCAL_DATA_KEYS,
  cacheBackendCollection,
  deleteLocalRecord,
  markLocalDataMode,
  readLocalCollection,
  updateLocalRecord,
  upsertLocalRecord,
} from "./localDataService";
import {
  createClassVideoSettings,
  ensureVideoSettings,
  getBackendVideoStatus,
  getJitsiConfig,
  getJoinOpenTime,
  VIDEO_PROVIDER,
  VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE,
} from "./videoProviderService";
import { generateRecurringSessionDates } from "./recurrenceService";

const CLASS_STATUS_TRANSITIONS = {
  Scheduled: ["Live"],
  Live: ["Ended"],
  Ended: ["Completed"],
  Completed: [],
};

function validateStatusTransition(currentStatus, nextStatus) {
  if (!nextStatus || nextStatus === currentStatus) return;
  if (!CLASS_STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    throw new Error(`Class status cannot change from ${currentStatus || "unknown"} to ${nextStatus}.`);
  }
}

function normalizeClass(classData, providerConfig = {}) {
  return {
    ...ensureVideoSettings(classData, providerConfig),
    recurrenceDays: Array.isArray(classData.recurrenceDays)
      ? classData.recurrenceDays
      : String(classData.recurrenceDays || "").split(",").filter(Boolean),
    videoProvider: VIDEO_PROVIDER,
    joinMode: classData.joinMode || "embedded",
    joinOpenTime:
      classData.joinOpenTime || getJoinOpenTime(classData)?.toISOString() || "",
  };
}

export async function createClassSeries(seriesData) {
  const dates = generateRecurringSessionDates(seriesData);
  const seriesId = seriesData.seriesId || `series-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const seriesName = seriesData.seriesName || seriesData.className;
  const baseId = Date.now();
  const sessions = [];

  for (let index = 0; index < dates.length; index += 1) {
    const date = dates[index];
    const session = await createClass({
      ...seriesData,
      id: baseId + index,
      classType: "Recurring",
      seriesId,
      seriesName,
      seriesStartDate: seriesData.startDate,
      seriesEndDate: seriesData.endDate,
      date,
      time: seriesData.startTime,
      startTime: `${date}T${seriesData.startTime}:00`,
      endTime: `${date}T${seriesData.endTime}:00`,
      seriesStartTime: seriesData.startTime,
      seriesEndTime: seriesData.endTime,
      sessionNumber: index + 1,
      sessionCount: dates.length,
      status: "Scheduled",
      roomName: undefined,
      meetingLink: undefined,
      createdAt: new Date(baseId + index).toISOString(),
    });
    sessions.push(session);
  }
  return sessions;
}

function normalizeClasses(classes, providerConfig = {}) {
  return classes.map((classData) => normalizeClass(classData, providerConfig));
}

async function getJaasPublicConfig() {
  const videoStatus = await getBackendVideoStatus();
  if (!videoStatus?.configured) {
    throw new Error(VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE);
  }
  try {
    const config = await apiRequest("/api/jaas/config");
    return { ...config, configured: true };
  } catch (error) {
    throw error;
  }
}

export async function getClasses() {
  try {
    const [classes, providerConfig] = await Promise.all([
      apiRequest("/classes"),
      getJaasPublicConfig(),
    ]);
    if (isLocalModeResponse(classes)) {
      markLocalDataMode();
      const normalizedClasses = normalizeClasses(
        readLocalCollection(LOCAL_DATA_KEYS.classes, sampleClasses),
        providerConfig
      );
      return cacheBackendCollection(LOCAL_DATA_KEYS.classes, normalizedClasses, sampleClasses);
    }
    const normalizedClasses = normalizeClasses(classes, providerConfig);
    return cacheBackendCollection(LOCAL_DATA_KEYS.classes, normalizedClasses, sampleClasses);
  } catch {
    markLocalDataMode();
    const normalizedClasses = normalizeClasses(
      readLocalCollection(LOCAL_DATA_KEYS.classes, sampleClasses),
      getJitsiConfig()
    );
    return cacheBackendCollection(LOCAL_DATA_KEYS.classes, normalizedClasses, sampleClasses);
  }
}

export async function createClass(classData) {
  if (classData.status && classData.status !== "Scheduled") {
    throw new Error("New classes must have Scheduled status.");
  }
  // Classroom identity is generated exactly once here and then persisted.
  const providerConfig = await getJaasPublicConfig();
  const preparedClass = createClassVideoSettings({
    ...classData,
    id: classData.id || Date.now(),
    createdAt: classData.createdAt || new Date().toISOString(),
  }, providerConfig);
  if (!preparedClass.roomName || !preparedClass.meetingLink) {
    throw new Error("Production video provider is not configured.");
  }
  console.info("Created class roomName:", preparedClass.roomName);
  try {
    const savedClass = await apiRequest("/classes", {
      method: "POST",
      body: JSON.stringify(preparedClass),
    });
    if (isLocalModeResponse(savedClass)) {
      markLocalDataMode();
      const localClass = normalizeClass(preparedClass, providerConfig);
      return upsertLocalRecord(LOCAL_DATA_KEYS.classes, localClass, sampleClasses);
    }
    return upsertLocalRecord(LOCAL_DATA_KEYS.classes, normalizeClass(savedClass, providerConfig), sampleClasses);
  } catch (error) {
    if (error.status) throw error;
    markLocalDataMode();
    const localClass = normalizeClass(preparedClass, providerConfig);
    return upsertLocalRecord(LOCAL_DATA_KEYS.classes, localClass, sampleClasses);
  }
}

export async function updateClass(id, updates) {
  const currentClass = readLocalCollection(LOCAL_DATA_KEYS.classes, sampleClasses)
    .find((item) => String(item.id) === String(id));
  validateStatusTransition(currentClass?.status, updates.status);
  const preparedUpdates = normalizeClass({
    ...currentClass,
    ...updates,
    id,
    // A class keeps the room identity assigned at creation.
    roomName: currentClass?.roomName,
    meetingLink: currentClass?.meetingLink,
  });
  try {
    const updatedClass = await apiRequest(`/classes/${id}`, {
      method: "PUT",
      body: JSON.stringify(preparedUpdates),
    });
    if (isLocalModeResponse(updatedClass)) {
      markLocalDataMode();
      return updateLocalRecord(LOCAL_DATA_KEYS.classes, id, preparedUpdates, sampleClasses);
    }
    return upsertLocalRecord(LOCAL_DATA_KEYS.classes, updatedClass, sampleClasses);
  } catch (error) {
    if (error.status) throw error;
    markLocalDataMode();
    return updateLocalRecord(LOCAL_DATA_KEYS.classes, id, preparedUpdates, sampleClasses);
  }
}

export async function deleteClass(id) {
  try {
    const response = await apiRequest(`/classes/${id}`, { method: "DELETE" });
    if (isLocalModeResponse(response)) markLocalDataMode();
  } catch {
    markLocalDataMode();
  }
  deleteLocalRecord(LOCAL_DATA_KEYS.classes, id, sampleClasses);
}
