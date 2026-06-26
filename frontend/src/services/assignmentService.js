import { apiRequest, isLocalModeResponse } from "./apiClient";
import { sampleAssignments } from "../data/demoData";
import {
  LOCAL_DATA_KEYS,
  cacheBackendCollection,
  deleteLocalRecord,
  markLocalDataMode,
  readLocalCollection,
  updateLocalRecord,
  upsertLocalRecord,
  writeLocalCollection,
} from "./localDataService";

const ASSIGNMENT_STATUSES = ["Not Started", "In Progress", "Completed"];

function normalizeAssignment(assignment) {
  return {
    ...assignment,
    status: ASSIGNMENT_STATUSES.includes(assignment.status)
      ? assignment.status
      : "Not Started",
    completionDate: assignment.completionDate || null,
  };
}

function mergeLocalProgress(backendAssignments, localAssignments) {
  return backendAssignments.map((assignment) => {
    const normalized = normalizeAssignment(assignment);
    const localAssignment = localAssignments.find(
      (item) => String(item.id) === String(assignment.id)
    );

    if (!localAssignment || !ASSIGNMENT_STATUSES.includes(localAssignment.status)) {
      return normalized;
    }

    return {
      ...normalized,
      status: localAssignment.status,
      completionDate: localAssignment.completionDate || null,
    };
  });
}

export async function getAssignments() {
  try {
    const localAssignments = readLocalCollection(
      LOCAL_DATA_KEYS.assignments,
      sampleAssignments
    );
    const backendAssignments = await apiRequest("/assignments");
    if (isLocalModeResponse(backendAssignments)) {
      markLocalDataMode();
      const assignments = localAssignments.map(normalizeAssignment);
      writeLocalCollection(LOCAL_DATA_KEYS.assignments, assignments);
      return assignments;
    }
    const assignments = mergeLocalProgress(backendAssignments, localAssignments);
    const cachedAssignments = cacheBackendCollection(
      LOCAL_DATA_KEYS.assignments,
      assignments,
      sampleAssignments
    );
    const normalizedAssignments = cachedAssignments.map(normalizeAssignment);
    writeLocalCollection(LOCAL_DATA_KEYS.assignments, normalizedAssignments);
    return normalizedAssignments;
  } catch {
    markLocalDataMode();
    const assignments = readLocalCollection(
      LOCAL_DATA_KEYS.assignments,
      sampleAssignments
    ).map(normalizeAssignment);
    writeLocalCollection(LOCAL_DATA_KEYS.assignments, assignments);
    return assignments;
  }
}

export async function createAssignment(assignment) {
  try {
    const backendAssignment = await apiRequest("/assignments", {
      method: "POST",
      body: JSON.stringify(assignment),
    });
    if (isLocalModeResponse(backendAssignment)) {
      markLocalDataMode();
      const localAssignment = normalizeAssignment({
        ...assignment,
        id: assignment.id || Date.now(),
      });
      return upsertLocalRecord(
        LOCAL_DATA_KEYS.assignments,
        localAssignment,
        sampleAssignments
      );
    }
    const savedAssignment = normalizeAssignment({
      ...backendAssignment,
      status: assignment.status,
      completionDate: assignment.completionDate,
    });
    return upsertLocalRecord(
      LOCAL_DATA_KEYS.assignments,
      savedAssignment,
      sampleAssignments
    );
  } catch {
    markLocalDataMode();
    const localAssignment = normalizeAssignment({
      ...assignment,
      id: assignment.id || Date.now(),
    });
    return upsertLocalRecord(
      LOCAL_DATA_KEYS.assignments,
      localAssignment,
      sampleAssignments
    );
  }
}

export async function updateAssignment(id, updates) {
  try {
    const backendAssignment = await apiRequest(`/assignments/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    if (isLocalModeResponse(backendAssignment)) {
      markLocalDataMode();
      return updateLocalRecord(
        LOCAL_DATA_KEYS.assignments,
        id,
        updates,
        sampleAssignments
      );
    }
    const updatedAssignment = normalizeAssignment({
      ...backendAssignment,
      ...updates,
    });
    return upsertLocalRecord(
      LOCAL_DATA_KEYS.assignments,
      updatedAssignment,
      sampleAssignments
    );
  } catch {
    markLocalDataMode();
    return updateLocalRecord(
      LOCAL_DATA_KEYS.assignments,
      id,
      updates,
      sampleAssignments
    );
  }
}

export async function deleteAssignment(id) {
  try {
    const response = await apiRequest(`/assignments/${id}`, { method: "DELETE" });
    if (isLocalModeResponse(response)) markLocalDataMode();
  } catch {
    markLocalDataMode();
  }
  try {
    await apiRequest(`/api/email/schedules/${id}`, { method: "DELETE" });
  } catch {
    // Assignment deletion still succeeds locally if the scheduler is offline.
  }
  deleteLocalRecord(LOCAL_DATA_KEYS.assignments, id, sampleAssignments);
}
