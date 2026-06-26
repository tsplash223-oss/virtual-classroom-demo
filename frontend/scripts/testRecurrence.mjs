import assert from "node:assert/strict";
import { generateRecurringSessionDates, sessionsForAssignmentTarget } from "../src/services/recurrenceService.js";
import { createMeetingLink, generateRoomName } from "../src/services/videoProviderService.js";

const dates = generateRecurringSessionDates({
  startDate: "2026-07-06",
  endDate: "2026-07-17",
  recurrenceDays: ["Monday", "Wednesday", "Friday"],
});

assert.deepEqual(dates, [
  "2026-07-06",
  "2026-07-08",
  "2026-07-10",
  "2026-07-13",
  "2026-07-15",
  "2026-07-17",
]);
const rooms = dates.map((date, index) => generateRoomName({
  id: index + 1,
  className: "Two Week Defensive Driving",
  courseType: "Defensive Driving",
  date,
}));
assert.equal(new Set(rooms).size, 6);
const links = rooms.map((roomName) => createMeetingLink(
  { roomName },
  { domain: "8x8.vc", appId: "test-app" }
));
assert.equal(new Set(links).size, 6);
assert.ok(links.every((link, index) => link.endsWith(`/${rooms[index]}`)));
const sessionRecords = dates.map((date, index) => ({ id: index + 1, date, seriesId: "series-test" }));
assert.equal(sessionsForAssignmentTarget(sessionRecords, "series:series-test").length, 6);
console.log("Recurring M/W/F two-week generation test passed (6 sessions).");
