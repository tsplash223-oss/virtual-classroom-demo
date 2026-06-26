import { apiRequest } from "./apiClient";

const STORAGE_PREFIX = "greenLightDrivers";

export const LOCAL_DATA_KEYS = {
  students: `${STORAGE_PREFIX}.students`,
  classes: `${STORAGE_PREFIX}.classes`,
  assignments: `${STORAGE_PREFIX}.assignments`,
};

const TEST_DATA_KEYS = [
  LOCAL_DATA_KEYS.students,
  LOCAL_DATA_KEYS.classes,
  LOCAL_DATA_KEYS.assignments,
  `${STORAGE_PREFIX}.userAccounts`,
  `${STORAGE_PREFIX}.managementSessions`,
  `${STORAGE_PREFIX}.emailStatuses`,
  `${STORAGE_PREFIX}.emailActivity`,
  `${STORAGE_PREFIX}.attendance`,
  `${STORAGE_PREFIX}.certificates`,
  `${STORAGE_PREFIX}.studentLanguages`,
];

function cloneRecords(records) {
  return records.map((record) => ({ ...record }));
}

export function readLocalCollection(storageKey, fallbackRecords = []) {
  try {
    const storedValue = localStorage.getItem(storageKey);
    if (storedValue) {
      const records = JSON.parse(storedValue);
      if (Array.isArray(records)) return records;
    }
  } catch {
    // Replace unreadable local data with a safe starter collection below.
  }

  return writeLocalCollection(storageKey, cloneRecords(fallbackRecords));
}

export function writeLocalCollection(storageKey, records) {
  localStorage.setItem(storageKey, JSON.stringify(records));
  return records;
}

export function cacheBackendCollection(storageKey, backendRecords, fallbackRecords = []) {
  if (Array.isArray(backendRecords) && backendRecords.length > 0) {
    return writeLocalCollection(storageKey, backendRecords);
  }

  const localRecords = readLocalCollection(storageKey, fallbackRecords);
  if (localRecords.length > 0) {
    markLocalDataMode();
    return localRecords;
  }

  return writeLocalCollection(storageKey, []);
}

export function upsertLocalRecord(storageKey, record, fallbackRecords = []) {
  const records = readLocalCollection(storageKey, fallbackRecords);
  const existingIndex = records.findIndex(
    (item) => String(item.id) === String(record.id)
  );

  if (existingIndex >= 0) records[existingIndex] = record;
  else records.unshift(record);

  writeLocalCollection(storageKey, records);
  return record;
}

export function updateLocalRecord(storageKey, id, updates, fallbackRecords = []) {
  const records = readLocalCollection(storageKey, fallbackRecords);
  let updatedRecord = null;
  const nextRecords = records.map((record) => {
    if (String(record.id) !== String(id)) return record;
    updatedRecord = { ...record, ...updates };
    return updatedRecord;
  });

  writeLocalCollection(storageKey, nextRecords);
  return updatedRecord;
}

export function deleteLocalRecord(storageKey, id, fallbackRecords = []) {
  const records = readLocalCollection(storageKey, fallbackRecords);
  writeLocalCollection(
    storageKey,
    records.filter((record) => String(record.id) !== String(id))
  );
}

let usingLocalDataMode = false;
const dataModeListeners = new Set();

export function markLocalDataMode() {
  usingLocalDataMode = true;
  dataModeListeners.forEach((listener) => listener(true));
}

export function isUsingLocalDataMode() {
  return usingLocalDataMode;
}

export function subscribeToDataMode(listener) {
  dataModeListeners.add(listener);
  return () => dataModeListeners.delete(listener);
}

export async function clearLocalTestData() {
  // Write empty values instead of removing collection keys so demo fallbacks do not return.
  for (const key of TEST_DATA_KEYS) {
    const emptyValue = key.endsWith("emailStatuses") || key.endsWith("attendance") || key.endsWith("studentLanguages")
      ? {}
      : [];
    localStorage.setItem(key, JSON.stringify(emptyValue));
  }

  try {
    await apiRequest("/api/email/schedules", { method: "DELETE" });
  } catch {
    // The browser data still clears when the optional local backend is offline.
  }
}
