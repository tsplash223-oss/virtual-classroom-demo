import { isDatabaseConfigured, query } from "./db.js";
import {
  createConfiguredMeetingLink,
  getJitsiConfig,
  VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE,
} from "./jaasConfig.js";
import { generateClassRoomName } from "./classRoomIdentity.js";

export function isUsableClassMeetingLink(value) {
  try {
    const url = new URL(String(value || "").trim());
    const hostname = url.hostname.toLowerCase();
    const config = getJitsiConfig();
    return (
      config.configured &&
      ["http:", "https:"].includes(url.protocol) &&
      Boolean(url.pathname.replace(/\//g, "")) &&
      hostname === config.domain.toLowerCase() &&
      hostname !== "localhost" &&
      hostname !== "127.0.0.1" &&
      hostname !== "::1"
    );
  } catch {
    return false;
  }
}

export async function resolveAssignedClassMeetingLink({ classId, joinLink } = {}) {
  let resolvedLink = String(joinLink || "").trim();
  let savedRoomName = "";
  const normalizedClassId = Number(classId);

  if (isDatabaseConfigured() && Number.isInteger(normalizedClassId) && normalizedClassId > 0) {
    const result = await query(
      `SELECT id, room_name AS "roomName", class_name AS "className",
              course_type AS "courseType", start_time AS "startTime"
       FROM classes WHERE id = $1`,
      [normalizedClassId]
    );
    const classData = result.rows[0];
    savedRoomName = String(classData?.roomName || "").trim();
    if (classData && !savedRoomName) {
      savedRoomName = generateClassRoomName(classData);
      const repairedLink = createConfiguredMeetingLink(savedRoomName);
      await query(
        "UPDATE classes SET room_name = $1, meeting_link = NULLIF($2, '') WHERE id = $3",
        [savedRoomName, repairedLink, classData.id]
      );
    }
  }

  // Reminder links are derived from the same stable room identity used by the
  // classroom, so an old saved public-Jitsi URL cannot leak into production.
  const configuredLink = createConfiguredMeetingLink(savedRoomName);
  if (savedRoomName || configuredLink) resolvedLink = configuredLink;

  if (!isUsableClassMeetingLink(resolvedLink)) {
    const error = new Error(savedRoomName ? VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE : "The assigned class does not have a valid saved meeting link.");
    error.status = 409;
    throw error;
  }

  return resolvedLink;
}
