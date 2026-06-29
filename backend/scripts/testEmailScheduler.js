import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const testFile = path.join(
  os.tmpdir(),
  `greenlight-email-scheduler-${process.pid}.json`
);
process.env.EMAIL_SCHEDULE_FILE = testFile;
process.env.APP_URL = "https://portal.example.com";

const { listEmailSchedules, parseScheduleDate, upsertEmailSchedule } = await import(
  "../emailScheduleStore.js"
);
const { checkScheduledEmails } = await import("../emailScheduler.js");

try {
  assert.equal(
    parseScheduleDate("2026-06-22 at 11:30").getTime(),
    parseScheduleDate("2026-06-22T11:30").getTime()
  );
  assert.equal(
    parseScheduleDate(null, { date: "2026-06-22", time: "11:30" }).getTime(),
    parseScheduleDate("2026-06-22T11:30").getTime()
  );
  assert.equal(parseScheduleDate("not-a-date"), null);

  await upsertEmailSchedule({
    assignmentId: "scheduler-test",
    classId: 101,
    recipient: "demo.student@example.com",
    payload: { firstName: "Alex", className: "Demo Test Class" },
    reminderScheduledFor: "2026-01-01T00:00:00.000Z",
    startingSoonScheduledFor: "2026-01-01T00:05:00.000Z",
  });

  let sends = 0;
  const sentMessages = [];
  const fakeSend = async (message) => {
    sends += 1;
    sentMessages.push(message);
    return { messageId: `fake-${sends}`, threadId: null };
  };

  const first = await checkScheduledEmails({
    now: new Date("2026-01-01T00:10:00.000Z"),
    sendEmail: fakeSend,
  });
  const second = await checkScheduledEmails({
    now: new Date("2026-01-01T00:11:00.000Z"),
    sendEmail: fakeSend,
  });
  const [schedule] = await listEmailSchedules();

  assert.deepEqual(first, { sent: 2, failed: 0 });
  assert.deepEqual(second, { sent: 0, failed: 0 });
  assert.equal(sends, 2);
  assert.equal(schedule.reminder.status, "Sent");
  assert.equal(schedule.startingSoon.status, "Sent");
  assert.ok(schedule.reminder.sentAt);
  assert.ok(schedule.startingSoon.sentAt);
  assert.ok(sentMessages.every((message) => message.body.includes("https://portal.example.com/class/101")));
  assert.ok(sentMessages.every((message) => !message.body.includes("8x8.vc")));
  assert.equal(schedule.payload.joinLink, "https://portal.example.com/class/101");

  await upsertEmailSchedule({
    assignmentId: "scheduler-failure-test",
    classId: 102,
    recipient: "demo.student@example.com",
    payload: { firstName: "Jordan", className: "Demo Test Class" },
    reminderScheduledFor: "2026-01-01T00:00:00.000Z",
    startingSoonScheduledFor: "2026-01-01T00:05:00.000Z",
  });
  const failed = await checkScheduledEmails({
    now: new Date("2026-01-01T00:10:00.000Z"),
    sendEmail: async () => {
      throw new Error("Test Gmail failure");
    },
  });
  const failureRetry = await checkScheduledEmails({
    now: new Date("2026-01-01T00:11:00.000Z"),
    sendEmail: fakeSend,
  });
  const failureSchedule = (await listEmailSchedules()).find(
    (item) => item.assignmentId === "scheduler-failure-test"
  );

  assert.deepEqual(failed, { sent: 0, failed: 2 });
  assert.deepEqual(failureRetry, { sent: 0, failed: 0 });
  assert.equal(failureSchedule.reminder.status, "Failed");
  assert.equal(failureSchedule.startingSoon.status, "Failed");
  assert.equal(failureSchedule.reminder.error, "Test Gmail failure");
  console.log("Scheduler due-send and duplicate-prevention test passed.");
} finally {
  await unlink(testFile).catch(() => undefined);
}
