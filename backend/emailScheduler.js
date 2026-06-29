import { classReminderTemplate, startingSoonTemplate } from "./emailTemplates.js";
import { sendGmailMessage } from "./gmailService.js";
import {
  listEmailSchedules,
  parseScheduleDate,
  updateScheduleEvent,
  updateSchedulePayload,
} from "./emailScheduleStore.js";
import { createPlatformClassLink } from "./appUrl.js";

const schedulerState = {
  running: false,
  startedAt: null,
  lastCheckedAt: null,
  lastError: null,
  intervalMs: null,
};

function eventSendAt(event) {
  return parseScheduleDate(event?.sendAt || event?.scheduledFor);
}

function isDue(event, now) {
  if (event?.status !== "Scheduled") return false;
  const sendAt = eventSendAt(event);
  return Boolean(sendAt && now.getTime() >= sendAt.getTime());
}

function logScheduleCheck(schedule, kind, event, now) {
  const sendAt = eventSendAt(event);
  if (!sendAt) {
    console.error("Invalid schedule date", {
      studentName: schedule.studentName,
      recipientEmail: schedule.recipient,
      emailType: kind,
      scheduledSendTime: event?.sendAt || event?.scheduledFor || null,
      currentServerTime: now.toISOString(),
      status: event?.status || "Invalid schedule date",
    });
    return;
  }
  console.info("Scheduled email record", {
    studentName: schedule.studentName,
    recipientEmail: schedule.recipient,
    emailType: kind,
    scheduledSendTime: sendAt.toISOString(),
    currentServerTime: now.toISOString(),
    status: event.status,
  });
}

export async function checkScheduledEmails({ now = new Date(), sendEmail = sendGmailMessage } = {}) {
  console.info("Checking scheduled emails...");
  schedulerState.lastCheckedAt = now.toISOString();
  const schedules = await listEmailSchedules();
  const result = { sent: 0, failed: 0 };
  let lastRunError = null;

  for (const schedule of schedules) {
    for (const kind of ["reminder", "startingSoon"]) {
      const event = schedule[kind];
      if (!event) continue;
      logScheduleCheck(schedule, kind, event, now);
      if (event?.status === "Invalid schedule date") lastRunError = "Invalid schedule date";
      if (!isDue(event, now)) continue;

      const claimed = await updateScheduleEvent(
        schedule.assignmentId,
        kind,
        { status: "Sending", error: null },
        { requireScheduled: true }
      );
      if (!claimed) continue;

      try {
        // Rebuild at send time so even legacy schedules containing a JaaS URL
        // can never expose that provider link to a student.
        const joinLink = createPlatformClassLink(schedule.classId);
        const deliveryPayload = { ...schedule.payload, joinLink };
        if (joinLink !== schedule.payload?.joinLink) {
          await updateSchedulePayload(schedule.assignmentId, { joinLink });
        }
        const template = kind === "reminder"
          ? classReminderTemplate(deliveryPayload)
          : startingSoonTemplate(deliveryPayload);
        const gmailResult = await sendEmail({ to: schedule.recipient, ...template });
        const sentAt = new Date().toISOString();
        await updateScheduleEvent(schedule.assignmentId, kind, {
          status: gmailResult.simulated ? "Simulated" : "Sent",
          sentAt,
          error: null,
          messageId: gmailResult.messageId || null,
          threadId: gmailResult.threadId || null,
        });
        result.sent += 1;
        console.info(gmailResult.simulated ? "Scheduled email simulated" : "Scheduled email sent", {
          studentName: schedule.studentName,
          recipientEmail: schedule.recipient,
          emailType: kind,
          sentAt,
        });
      } catch (error) {
        lastRunError = error.message;
        await updateScheduleEvent(schedule.assignmentId, kind, {
          status: "Failed",
          error: error.message,
          failedAt: new Date().toISOString(),
        });
        result.failed += 1;
        console.error("Scheduled email failed", {
          studentName: schedule.studentName,
          recipientEmail: schedule.recipient,
          emailType: kind,
          error: error.message,
        });
      }
    }
  }
  schedulerState.lastError = lastRunError;
  return result;
}

export async function getEmailSchedulerStatus() {
  const schedules = await listEmailSchedules();
  const pending = [];
  for (const schedule of schedules) {
    for (const kind of ["reminder", "startingSoon"]) {
      const event = schedule[kind];
      if (event?.status !== "Scheduled") continue;
      const sendAt = eventSendAt(event);
      if (sendAt) pending.push({ assignmentId: schedule.assignmentId, kind, sendAt: sendAt.toISOString() });
    }
  }
  pending.sort((a, b) => new Date(a.sendAt) - new Date(b.sendAt));
  return {
    mode: schedulerState.running ? "Running" : "Not Running",
    running: schedulerState.running,
    startedAt: schedulerState.startedAt,
    lastCheckedAt: schedulerState.lastCheckedAt,
    pendingCount: pending.length,
    nextEmailDue: pending[0]?.sendAt || null,
    lastError: schedulerState.lastError,
    intervalMs: schedulerState.intervalMs,
    environment: process.env.NODE_ENV === "production" ? "production" : "development",
  };
}

export function startEmailScheduler() {
  const intervalMs = process.env.NODE_ENV === "production" ? 60000 : 15000;
  let checking = false;
  schedulerState.running = true;
  schedulerState.startedAt = new Date().toISOString();
  schedulerState.intervalMs = intervalMs;
  schedulerState.lastError = null;

  const check = async () => {
    if (checking) return;
    checking = true;
    try {
      await checkScheduledEmails();
    } catch (error) {
      schedulerState.lastError = error.message;
      console.error("Email scheduler error", { error: error.message });
    } finally {
      checking = false;
    }
  };

  console.info("Email scheduler started");
  void check();
  const timer = setInterval(check, intervalMs);
  return () => {
    clearInterval(timer);
    schedulerState.running = false;
  };
}
