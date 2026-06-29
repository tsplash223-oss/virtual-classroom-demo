import { sendGmailMessage } from "./gmailService.js";
import {
  deleteEmailSchedule,
  clearEmailSchedules,
  listEmailSchedules,
  patchEmailSchedule,
  updateScheduleEvent,
  upsertEmailSchedule,
} from "./emailScheduleStore.js";
import { getEmailSchedulerStatus } from "./emailScheduler.js";
import {
  accountCreatedTemplate,
  certificateTemplate,
  classReminderTemplate,
  startingSoonTemplate,
} from "./emailTemplates.js";
import { createPlatformClassLink } from "./appUrl.js";

const TEST_EMAIL_SUBJECT = "Green Light Drivers Email System Test";
const TEST_EMAIL_BODY =
  "This is a successful test email from the Green Light Drivers Virtual Classroom platform.";
const MAX_CERTIFICATE_BYTES = 10 * 1024 * 1024;

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseCertificateAttachment(body) {
  if (!body?.certificateData) return null;
  const match = String(body.certificateData).match(
    /^data:application\/pdf;base64,([A-Za-z0-9+/=\s]+)$/
  );
  if (!match) {
    const error = new Error("The uploaded certificate must be a PDF.");
    error.status = 400;
    throw error;
  }
  const data = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (!data.length || data.length > MAX_CERTIFICATE_BYTES) {
    const error = new Error("The certificate PDF must be smaller than 10 MB.");
    error.status = 400;
    throw error;
  }
  if (data.subarray(0, 5).toString("ascii") !== "%PDF-") {
    const error = new Error("The uploaded certificate is not a valid PDF.");
    error.status = 400;
    throw error;
  }
  return { data, fileName: String(body.certificateFileName || "certificate.pdf") };
}

function sendRoute(
  app,
  path,
  templateFactory,
  { certificate = false, scheduleKind = null } = {}
) {
  app.post(path, async (req, res) => {
    const to = String(req.body?.to || req.body?.email || "").trim();
    if (!isValidEmail(to)) {
      return res.status(400).json({
        success: false,
        error: "A valid recipient email is required.",
      });
    }

    const assignmentId = req.body?.assignmentId;

    try {
      if (scheduleKind && assignmentId != null) {
        await updateScheduleEvent(assignmentId, scheduleKind, {
          status: "Sending",
          error: null,
        });
      }
      const messageData = { ...(req.body || {}) };
      if (scheduleKind) {
        messageData.joinLink = createPlatformClassLink(messageData.classId);
      }
      const message = templateFactory(messageData);
      const attachment = certificate ? parseCertificateAttachment(req.body) : null;
      const result = await sendGmailMessage({ to, ...message, attachment });

      if (scheduleKind && assignmentId != null) {
        try {
          await updateScheduleEvent(assignmentId, scheduleKind, {
            status: result.simulated ? "Simulated" : "Sent",
            sentAt: new Date().toISOString(),
            error: null,
            messageId: result.messageId,
            threadId: result.threadId,
          });
        } catch (scheduleError) {
          console.error("Unable to record manual email status", {
            assignmentId,
            kind: scheduleKind,
            error: scheduleError.message,
          });
        }
      }

      return res.json({
        success: true,
        simulated: result.simulated === true,
        message: result.simulated
          ? "Demo mode: email simulated, not sent."
          : attachment
          ? "Email sent successfully with certificate attached."
          : "Email sent successfully.",
        to,
        messageId: result.messageId,
        threadId: result.threadId,
        attachmentIncluded: Boolean(attachment),
      });
    } catch (error) {
      if (scheduleKind && assignmentId != null) {
        try {
          await updateScheduleEvent(assignmentId, scheduleKind, {
            status: "Failed",
            failedAt: new Date().toISOString(),
            error: error.message,
          });
        } catch (scheduleError) {
          console.error("Unable to record manual email failure", {
            assignmentId,
            kind: scheduleKind,
            error: scheduleError.message,
          });
        }
      }
      console.error("Gmail production email failed", {
        route: path,
        to,
        code: error.code || "GMAIL_UNKNOWN_ERROR",
        message: error.message,
        details: error.details || null,
      });
      return res.status(error.status || (error.code === "GMAIL_NOT_CONFIGURED" ? 503 : 502)).json({
        success: false,
        error: error.status
          ? error.message
          : "The email could not be sent. Please try again.",
      });
    }
  });
}

export function registerEmailRoutes(app) {
  sendRoute(app, "/api/email/send-account-created", accountCreatedTemplate);
  sendRoute(app, "/api/email/send-class-reminder", classReminderTemplate, {
    scheduleKind: "reminder",
  });
  sendRoute(app, "/api/email/send-starting-soon", startingSoonTemplate, {
    scheduleKind: "startingSoon",
  });
  sendRoute(app, "/api/email/send-certificate", certificateTemplate, { certificate: true });

  app.get("/api/email/schedules", async (req, res) => {
    try {
      return res.json({ schedules: await listEmailSchedules() });
    } catch (error) {
      console.error("Unable to read email schedules", error);
      return res.status(500).json({ error: "Unable to read email schedules." });
    }
  });

  app.get("/api/email/scheduler/status", async (req, res) => {
    try {
      return res.json(await getEmailSchedulerStatus());
    } catch (error) {
      console.error("Unable to read email scheduler status", error);
      return res.status(500).json({ error: "Unable to read email scheduler status." });
    }
  });

  app.post("/api/email/schedules", async (req, res) => {
    try {
      const scheduleInput = {
        ...(req.body || {}),
        payload: { ...(req.body?.payload || {}) },
      };
      scheduleInput.payload.joinLink = createPlatformClassLink(scheduleInput.classId);
      const schedule = await upsertEmailSchedule(scheduleInput);
      return res.status(201).json({ schedule });
    } catch (error) {
      console.error("Unable to save email schedule", error);
      return res.status(error.status || 500).json({
        error: error.status ? error.message : "Unable to save email schedule.",
      });
    }
  });

  app.delete("/api/email/schedules", async (req, res) => {
    try {
      return res.json({ deleted: await clearEmailSchedules() });
    } catch (error) {
      console.error("Unable to clear email schedules", error);
      return res.status(500).json({ error: "Unable to clear email schedules." });
    }
  });

  app.patch("/api/email/schedules/:id", async (req, res) => {
    try {
      const schedule = await patchEmailSchedule(req.params.id, req.body || {});
      if (!schedule) return res.status(404).json({ error: "Email schedule not found." });
      return res.json({ schedule });
    } catch (error) {
      console.error("Unable to update email schedule", error);
      return res.status(error.status || 500).json({
        error: error.status ? error.message : "Unable to update email schedule.",
      });
    }
  });

  app.delete("/api/email/schedules/:assignmentId", async (req, res) => {
    try {
      const deleted = await deleteEmailSchedule(req.params.assignmentId);
      return res.json({ deleted });
    } catch (error) {
      console.error("Unable to delete email schedule", error);
      return res.status(error.status || 500).json({
        error: error.status ? error.message : "Unable to delete email schedule.",
      });
    }
  });

  const sendTest = async (req, res) => {
    const to = String(req.body?.to || "").trim();
    if (!isValidEmail(to)) {
      return res.status(400).json({ success: false, error: "A valid recipient email is required." });
    }
    try {
      const result = await sendGmailMessage({
        to,
        subject: String(req.body?.subject || TEST_EMAIL_SUBJECT).trim(),
        body: String(req.body?.body || TEST_EMAIL_BODY).trim(),
      });
      return res.json({
        success: true,
        message: result.simulated ? "Demo mode: email simulated, not sent." : "Email sent successfully",
        ...result,
      });
    } catch (error) {
      console.error("Gmail test email failed", {
        to,
        code: error.code || "GMAIL_UNKNOWN_ERROR",
        message: error.message,
        details: error.details || null,
      });
      return res.status(error.code === "GMAIL_NOT_CONFIGURED" ? 503 : 502).json({
        success: false,
        error: "The email could not be sent. Please check the backend Gmail configuration.",
      });
    }
  };

  app.post("/api/email/test", sendTest);
  app.post("/api/email/test-send", sendTest);
}
