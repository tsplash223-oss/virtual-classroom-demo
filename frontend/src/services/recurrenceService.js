const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function localDateFromValue(value) {
  const [year, month, day] = String(value || "").split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day, 12, 0, 0, 0) : null;
}

function localDateKey(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function generateRecurringSessionDates({ startDate, endDate, recurrenceDays = [] }) {
  const start = localDateFromValue(startDate);
  const end = localDateFromValue(endDate);
  const selectedDays = new Set(recurrenceDays);
  if (!start || !end || start > end) throw new Error("Choose a valid recurring class date range.");
  if (!selectedDays.size) throw new Error("Select at least one day of the week.");

  const dates = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    if (selectedDays.has(WEEKDAY_NAMES[cursor.getDay()])) dates.push(localDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
    if (dates.length > 500) throw new Error("A recurring series cannot exceed 500 sessions.");
  }
  if (!dates.length) throw new Error("The selected date range contains no matching class days.");
  return dates;
}

export function sessionsForAssignmentTarget(classes, targetKey) {
  const normalizedTarget = String(targetKey || "");
  if (normalizedTarget.startsWith("series:")) {
    const seriesId = normalizedTarget.slice("series:".length);
    return classes.filter((item) => item.seriesId === seriesId);
  }
  const classId = normalizedTarget.slice("class:".length);
  return classes.filter((item) => String(item.id) === classId);
}
