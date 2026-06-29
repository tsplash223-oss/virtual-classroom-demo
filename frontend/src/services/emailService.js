import { apiRequest } from "./apiClient";
import { emailTemplates, renderEmailTemplate } from "./emailTemplates";
import { createPlatformClassLink } from "./appUrl";

const EMAIL_STATUS_STORAGE_KEY = "greenLightDrivers.emailStatuses";
const EMAIL_ACTIVITY_STORAGE_KEY = "greenLightDrivers.emailActivity";

function readStoredValue(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function readEmailStatuses() {
  return readStoredValue(EMAIL_STATUS_STORAGE_KEY, {});
}

function writeEmailStatuses(statuses) {
  localStorage.setItem(EMAIL_STATUS_STORAGE_KEY, JSON.stringify(statuses));
  return statuses;
}

function readEmailActivity() {
  return readStoredValue(EMAIL_ACTIVITY_STORAGE_KEY, []);
}

function appendEmailActivity(activity) {
  const activities = readEmailActivity();
  if (activity.eventKey && activities.some((item) => item.eventKey === activity.eventKey)) {
    return activities;
  }
  const next = [{
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    ...activity,
  }, ...activities].slice(0, 200);
  localStorage.setItem(EMAIL_ACTIVITY_STORAGE_KEY, JSON.stringify(next));
  return next;
}

function emailResultStatus(response) {
  return response?.simulated ? "Simulated" : "Sent";
}

function emailResultMessage(response, fallback) {
  return response?.simulated
    ? "Demo mode: email simulated, not sent."
    : response?.message || fallback;
}

function updateEmailStatus(id, updates, generatedEmail) {
  const statuses = readEmailStatuses();
  statuses[id] = {
    ...(statuses[id] || {}),
    ...updates,
    ...(generatedEmail ? { lastGeneratedEmail: generatedEmail } : {}),
    updatedAt: new Date().toISOString(),
  };
  writeEmailStatuses(statuses);
  return statuses[id];
}

function formatStudentName(student) {
  return `${student?.firstName || ""} ${student?.lastName || ""}`.trim() || "Student";
}

function formatCourseName(student, classData) {
  return classData?.courseType || classData?.className || student?.course || "Green Light Drivers Course";
}

function buildTemplateVariables(student, classData) {
  return {
    StudentName: formatStudentName(student),
    Username: student?.username || "Not available",
    Password: student?.password || "Not available",
    CourseName: formatCourseName(student, classData),
    ClassDate: classData?.date || "To be announced",
    ClassTime: classData?.time || "To be announced",
    JoinLink: classData?.id != null ? createPlatformClassLink(classData.id) : "Not available",
    CompletionDate: new Date().toLocaleDateString(),
  };
}

function generateEmail(templateName, student, classData) {
  return renderEmailTemplate(emailTemplates[templateName], buildTemplateVariables(student, classData));
}

function productionPayload(student, classData = null) {
  return {
    to: student?.email,
    firstName: student?.firstName,
    lastName: student?.lastName,
    username: student?.username,
    password: student?.password,
    course: student?.course,
    courseName: formatCourseName(student, classData),
    className: classData?.className,
    classId: classData?.id,
    classDate: classData?.date,
    classTime: classData?.time,
    joinLink: classData?.id != null ? createPlatformClassLink(classData.id) : "Not available",
  };
}

function scheduledClassPayload(student, classData) {
  const payload = productionPayload(student, classData);
  return {
    firstName: payload.firstName,
    lastName: payload.lastName,
    course: payload.course,
    courseName: payload.courseName,
    className: payload.className,
    classDate: payload.classDate,
    classTime: payload.classTime,
    joinLink: payload.joinLink,
  };
}

function getClassStartTime(classData) {
  const directValue = String(classData?.startTime || "").trim();
  const dateValue = String(classData?.date || "").trim();
  let value = directValue || (/\s+at\s+|T\d{1,2}:\d{2}/i.test(dateValue)
    ? dateValue
    : [dateValue, classData?.time].filter(Boolean).join(" at "));
  if (!value) return null;
  value = value
    .replace(/\s+at\s+/i, "T")
    .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})$/, "$1T$2");
  const startTime = new Date(value);
  return Number.isNaN(startTime.getTime()) ? null : startTime;
}

export function getEmailStatuses() { return readEmailStatuses(); }
export function getEmailActivityLog() { return readEmailActivity(); }
export function generateAccountCreatedEmail(student) { return generateEmail("accountCreated", student, student?.assignedClass); }
export function generateClassReminderEmail(student, classData) { return generateEmail("classReminder", student, classData); }
export function generateStartingSoonEmail(student, classData) { return generateEmail("startingSoon", student, classData); }
export function generateCompletionEmail(student, classData) { return generateEmail("completion", student, classData); }

export async function sendAccountCreatedEmail(student, { automatic = false } = {}) {
  const statusId = `student-${student.id}`;
  const email = generateAccountCreatedEmail(student);
  try {
    const response = await apiRequest("/api/email/send-account-created", {
      method: "POST",
      body: JSON.stringify(productionPayload(student, student?.assignedClass)),
    });
    const resultStatus = emailResultStatus(response);
    updateEmailStatus(statusId, {
      accountEmailStatus: resultStatus,
      accountEmailSentAt: new Date().toISOString(),
      accountEmailError: null,
    }, email);
    appendEmailActivity({
      eventKey: automatic ? `account-auto-${student.id}` : undefined,
      type: "Account Email",
      status: resultStatus,
      studentId: student.id,
      studentName: formatStudentName(student),
      description: emailResultMessage(
        response,
        automatic ? "Account email sent when student was created." : "Account email sent again manually."
      ),
    });
    return response;
  } catch (error) {
    updateEmailStatus(statusId, {
      accountEmailStatus: "Failed",
      accountEmailError: error.message,
    }, email);
    appendEmailActivity({
      type: "Account Email",
      status: "Failed",
      studentId: student.id,
      studentName: formatStudentName(student),
      description: error.message,
    });
    throw error;
  }
}

export function onStudentCreated(student) {
  return sendAccountCreatedEmail(student, { automatic: true });
}

function mergeBackendSchedule(schedule) {
  if (!schedule?.assignmentId) return null;
  const updates = {
    reminderEmailStatus: schedule.reminder?.status || "Scheduled",
    reminderScheduledFor: schedule.reminder?.sendAt || schedule.reminder?.scheduledFor || null,
    reminderEmailSentAt: schedule.reminder?.sentAt || null,
    reminderEmailError: schedule.reminder?.error || null,
    startingSoonEmailStatus: schedule.startingSoon?.status || "Scheduled",
    startingSoonScheduledFor: schedule.startingSoon?.sendAt || schedule.startingSoon?.scheduledFor || null,
    startingSoonEmailSentAt: schedule.startingSoon?.sentAt || null,
    startingSoonEmailError: schedule.startingSoon?.error || null,
  };
  return updateEmailStatus(schedule.assignmentId, updates);
}

export async function refreshScheduledEmailStatuses() {
  const response = await apiRequest("/api/email/schedules");
  for (const schedule of response.schedules || []) {
    mergeBackendSchedule(schedule);
    for (const [kind, event] of [
      ["Reminder Email", schedule.reminder],
      ["Starting Soon Email", schedule.startingSoon],
    ]) {
      if (!event || !["Sent", "Failed"].includes(event.status)) continue;
      appendEmailActivity({
        eventKey: `scheduler-${schedule.assignmentId}-${kind}-${event.status}-${event.sentAt || event.failedAt || event.scheduledFor}`,
        type: kind,
        status: event.status,
        assignmentId: schedule.assignmentId,
        studentId: schedule.studentId,
        studentName: schedule.payload?.name ||
          `${schedule.payload?.firstName || ""} ${schedule.payload?.lastName || ""}`.trim(),
        description:
          event.status === "Sent"
            ? `${kind} sent automatically.`
            : event.error || `${kind} failed.`,
      });
    }
  }
  return readEmailStatuses();
}

export function getEmailSchedulerDebug() {
  return apiRequest("/api/email/scheduler/status");
}

export async function scheduleEmailTest(kind, student, classData, assignmentId) {
  if (!["reminder", "startingSoon"].includes(kind)) {
    throw new Error("Unknown scheduled email type.");
  }
  const scheduledSendAt = new Date(Date.now() + 60000).toISOString();
  const response = await apiRequest("/api/email/schedules", {
    method: "POST",
    body: JSON.stringify({
      assignmentId,
      studentId: student?.id,
      studentName: formatStudentName(student),
      classId: classData?.id,
      recipient: student?.email,
      payload: scheduledClassPayload(student, classData),
      emailType: kind,
      scheduledSendAt,
    }),
  });
  mergeBackendSchedule(response.schedule);
  appendEmailActivity({
    type: kind === "reminder" ? "Reminder Email" : "Starting Soon Email",
    status: "Scheduled",
    assignmentId,
    studentId: student?.id,
    studentName: formatStudentName(student),
    scheduledFor: scheduledSendAt,
    description: `${kind === "reminder" ? "Reminder" : "Starting soon"} test scheduled for one minute from now.`,
  });
  return response.schedule;
}

export async function onStudentAssignedToClass(student, classData, assignmentId) {
  const classStartTime = getClassStartTime(classData);
  let reminderTime = classStartTime ? new Date(classStartTime.getTime() - 86400000).toISOString() : null;
  let startingSoonTime = classStartTime ? new Date(classStartTime.getTime() - 1800000).toISOString() : null;
  let schedulerSyncError = null;
  let backendSchedule = null;

  try {
    const response = await apiRequest("/api/email/schedules", {
      method: "POST",
      body: JSON.stringify({
        assignmentId,
        studentId: student?.id,
        classId: classData?.id,
        recipient: student?.email,
        payload: scheduledClassPayload(student, classData),
        reminderScheduledFor: reminderTime,
        startingSoonScheduledFor: startingSoonTime,
      }),
    });
    backendSchedule = response.schedule;
    reminderTime = response.schedule?.reminder?.sendAt || response.schedule?.reminder?.scheduledFor || reminderTime;
    startingSoonTime = response.schedule?.startingSoon?.sendAt || response.schedule?.startingSoon?.scheduledFor || startingSoonTime;
  } catch (error) {
    schedulerSyncError = error.message;
    console.error("Unable to sync scheduled emails with backend", error);
  }

  updateEmailStatus(assignmentId, {
    reminderEmailStatus: schedulerSyncError ? "Failed" : backendSchedule?.reminder?.status || "Pending",
    reminderScheduledFor: reminderTime,
    reminderGeneratedEmail: generateClassReminderEmail(student, classData),
    startingSoonEmailStatus: schedulerSyncError ? "Failed" : backendSchedule?.startingSoon?.status || "Pending",
    startingSoonScheduledFor: startingSoonTime,
    startingSoonGeneratedEmail: generateStartingSoonEmail(student, classData),
    schedulerSyncStatus: schedulerSyncError ? "Failed" : "Synced",
    schedulerSyncError,
  });
  appendEmailActivity({
    eventKey: `reminder-scheduled-${assignmentId}`,
    type: "Reminder Email",
    status: schedulerSyncError ? "Failed" : backendSchedule?.reminder?.status || "Pending",
    assignmentId,
    studentId: student?.id,
    studentName: formatStudentName(student),
    scheduledFor: reminderTime,
    description: schedulerSyncError || backendSchedule?.reminder?.error || "Class reminder saved to the backend scheduler.",
  });
  appendEmailActivity({
    eventKey: `starting-soon-scheduled-${assignmentId}`,
    type: "Starting Soon Email",
    status: schedulerSyncError ? "Failed" : backendSchedule?.startingSoon?.status || "Pending",
    assignmentId,
    studentId: student?.id,
    studentName: formatStudentName(student),
    scheduledFor: startingSoonTime,
    description: schedulerSyncError || backendSchedule?.startingSoon?.error || "Starting soon email saved to the backend scheduler.",
  });
  return readEmailStatuses()[assignmentId];
}

async function sendClassEmail(kind, student, classData, assignmentId) {
  const isReminder = kind === "reminder";
  const route = isReminder ? "/api/email/send-class-reminder" : "/api/email/send-starting-soon";
  const statusField = isReminder ? "reminderEmailStatus" : "startingSoonEmailStatus";
  const email = isReminder
    ? generateClassReminderEmail(student, classData)
    : generateStartingSoonEmail(student, classData);
  try {
    const response = await apiRequest(route, {
      method: "POST",
      body: JSON.stringify({
        ...productionPayload(student, classData),
        assignmentId,
      }),
    });
    const resultStatus = emailResultStatus(response);
    updateEmailStatus(assignmentId, {
      [statusField]: resultStatus,
      [`${kind}EmailSentAt`]: new Date().toISOString(),
      [`${kind}EmailError`]: null,
    }, email);
    appendEmailActivity({
      type: isReminder ? "Reminder Email" : "Starting Soon Email",
      status: resultStatus,
      assignmentId,
      studentId: student?.id,
      studentName: formatStudentName(student),
      description: emailResultMessage(
        response,
        `${isReminder ? "Class reminder" : "Starting soon email"} sent manually.`
      ),
    });
    return response;
  } catch (error) {
    updateEmailStatus(assignmentId, {
      [statusField]: "Failed",
      [`${kind}EmailError`]: error.message,
    }, email);
    appendEmailActivity({
      type: isReminder ? "Reminder Email" : "Starting Soon Email",
      status: "Failed",
      assignmentId,
      studentId: student?.id,
      studentName: formatStudentName(student),
      description: error.message,
    });
    throw error;
  }
}

export function sendClassReminderNow(student, classData, assignmentId) {
  return sendClassEmail("reminder", student, classData, assignmentId);
}

export function sendStartingSoonNow(student, classData, assignmentId) {
  return sendClassEmail("startingSoon", student, classData, assignmentId);
}

export async function sendCertificateCompletionEmail(student, classData, assignmentId, certificate) {
  const email = generateCompletionEmail(student, classData);
  try {
    const response = await apiRequest("/api/email/send-certificate", {
      method: "POST",
      body: JSON.stringify({
        ...productionPayload(student, classData),
        certificateData: certificate.fileData,
        certificateFileName: certificate.fileName,
      }),
    });
    const resultStatus = emailResultStatus(response);
    updateEmailStatus(assignmentId, {
      certificateEmailStatus: resultStatus,
      certificateEmailSentAt: new Date().toISOString(),
      attachmentName: certificate.fileName,
      certificateId: certificate.id,
      certificateEmailError: null,
    }, email);
    appendEmailActivity({
      type: "Certificate Email",
      status: resultStatus,
      assignmentId,
      studentId: student?.id,
      studentName: formatStudentName(student),
      description: response.simulated
        ? "Demo mode: email simulated, not sent."
        : response.attachmentIncluded
        ? "Certificate email sent with the uploaded PDF."
        : "Email sent, attachment support not connected yet.",
    });
    return response;
  } catch (error) {
    updateEmailStatus(assignmentId, {
      certificateEmailStatus: "Failed",
      certificateEmailError: error.message,
    }, email);
    appendEmailActivity({
      type: "Certificate Email",
      status: "Failed",
      assignmentId,
      studentId: student?.id,
      studentName: formatStudentName(student),
      description: error.message,
    });
    throw error;
  }
}
