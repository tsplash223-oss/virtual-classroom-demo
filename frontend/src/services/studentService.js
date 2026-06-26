import { apiRequest, isLocalModeResponse } from "./apiClient";
import { sampleStudents } from "../data/demoData";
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
  createStudentLoginAccount,
  deleteStudentLoginAccount,
} from "./userAccountService";

export async function getStudents() {
  try {
    const students = await apiRequest("/students");
    if (isLocalModeResponse(students)) {
      markLocalDataMode();
      return readLocalCollection(LOCAL_DATA_KEYS.students, sampleStudents);
    }
    return cacheBackendCollection(
      LOCAL_DATA_KEYS.students,
      students,
      sampleStudents
    );
  } catch {
    markLocalDataMode();
    return readLocalCollection(LOCAL_DATA_KEYS.students, sampleStudents);
  }
}

export async function createStudent(student) {
  try {
    const savedStudent = await apiRequest("/students", {
      method: "POST",
      body: JSON.stringify(student),
    });
    if (isLocalModeResponse(savedStudent)) {
      markLocalDataMode();
      const localStudent = { ...student, id: student.id || Date.now() };
      const storedStudent = upsertLocalRecord(LOCAL_DATA_KEYS.students, localStudent, sampleStudents);
      createStudentLoginAccount(storedStudent);
      return storedStudent;
    }
    const storedStudent = upsertLocalRecord(LOCAL_DATA_KEYS.students, savedStudent, sampleStudents);
    createStudentLoginAccount(storedStudent);
    return storedStudent;
  } catch {
    markLocalDataMode();
    const localStudent = { ...student, id: student.id || Date.now() };
    const storedStudent = upsertLocalRecord(LOCAL_DATA_KEYS.students, localStudent, sampleStudents);
    createStudentLoginAccount(storedStudent);
    return storedStudent;
  }
}

export async function updateStudent(id, updates) {
  try {
    const updatedStudent = await apiRequest(`/students/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    if (isLocalModeResponse(updatedStudent)) {
      markLocalDataMode();
      const storedStudent = updateLocalRecord(LOCAL_DATA_KEYS.students, id, updates, sampleStudents);
      if (storedStudent) createStudentLoginAccount(storedStudent);
      return storedStudent;
    }
    const storedStudent = upsertLocalRecord(LOCAL_DATA_KEYS.students, updatedStudent, sampleStudents);
    createStudentLoginAccount(storedStudent);
    return storedStudent;
  } catch {
    markLocalDataMode();
    const storedStudent = updateLocalRecord(LOCAL_DATA_KEYS.students, id, updates, sampleStudents);
    if (storedStudent) createStudentLoginAccount(storedStudent);
    return storedStudent;
  }
}

export async function deleteStudent(id) {
  try {
    const response = await apiRequest(`/students/${id}`, { method: "DELETE" });
    if (isLocalModeResponse(response)) markLocalDataMode();
  } catch {
    markLocalDataMode();
  }
  deleteLocalRecord(LOCAL_DATA_KEYS.students, id, sampleStudents);
  deleteStudentLoginAccount(id);
}
