const STUDENT_LANGUAGE_STORAGE_KEY = "greenLightDrivers.studentLanguages";

function readLanguagePreferences() {
  try {
    return JSON.parse(localStorage.getItem(STUDENT_LANGUAGE_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

export function applySavedStudentLanguages(students) {
  const preferences = readLanguagePreferences();
  return students.map((student) => ({
    ...student,
    language: preferences[String(student.id)] || student.language,
  }));
}

export function saveStudentLanguage(studentId, language) {
  const preferences = readLanguagePreferences();
  preferences[String(studentId)] = language;
  localStorage.setItem(STUDENT_LANGUAGE_STORAGE_KEY, JSON.stringify(preferences));
  return language;
}

export function removeStudentLanguage(studentId) {
  const preferences = readLanguagePreferences();
  delete preferences[String(studentId)];
  localStorage.setItem(STUDENT_LANGUAGE_STORAGE_KEY, JSON.stringify(preferences));
}
