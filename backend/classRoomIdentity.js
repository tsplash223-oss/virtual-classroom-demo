function roomSlug(value, fallback) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || fallback;
}

export function generateClassRoomName(classData = {}) {
  const course = roomSlug(classData.courseType, "course");
  const className = roomSlug(classData.className, "class");
  const parsedTime = new Date(classData.createdAt || classData.startTime || "").getTime();
  const numericId = Number(classData.id);
  const timestamp = Number.isFinite(parsedTime)
    ? parsedTime
    : Number.isFinite(numericId) && numericId > 0
      ? numericId
      : Date.now();
  return `greenlight-${course}-${className}-${timestamp}`;
}
