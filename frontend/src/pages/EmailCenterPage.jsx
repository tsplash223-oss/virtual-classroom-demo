import { useEffect, useMemo, useRef, useState } from "react";
import {
  generateAccountCreatedEmail,
  generateClassReminderEmail,
  generateCompletionEmail,
  generateStartingSoonEmail,
  getEmailActivityLog,
  getEmailSchedulerDebug,
  getEmailStatuses,
  refreshScheduledEmailStatuses,
  scheduleEmailTest,
  sendAccountCreatedEmail,
  sendCertificateCompletionEmail,
  sendClassReminderNow,
  sendStartingSoonNow,
} from "../services/emailService";

const automationEmails = [
  {
    key: "reminder",
    title: "Class Reminder Email",
    previewLabel: "Preview Reminder Email",
    statusField: "reminderEmailStatus",
    scheduleField: "reminderScheduledFor",
    getStatusId: (row) => row.id,
    generateEmail: (row) => generateClassReminderEmail(row.student, row.classItem),
  },
  {
    key: "startingSoon",
    title: "Class Starting Soon Email",
    previewLabel: "Preview Starting Soon Email",
    statusField: "startingSoonEmailStatus",
    scheduleField: "startingSoonScheduledFor",
    getStatusId: (row) => row.id,
    generateEmail: (row) => generateStartingSoonEmail(row.student, row.classItem),
  },
];

function formatClassDateTime(classItem) {
  if (!classItem?.date && !classItem?.time) return "To be announced";
  return [classItem.date, classItem.time].filter(Boolean).join(" at ");
}

function getAutomationStatus(statuses, emailConfig, row) {
  return statuses[emailConfig.getStatusId(row)]?.[emailConfig.statusField] || "Pending";
}

function getCompletionStatus(statuses, rowId) {
  if (statuses[rowId]?.certificateEmailStatus === "Sent") return "Sent";
  if (statuses[rowId]?.certificateEmailStatus === "Simulated") return "Simulated";
  if (statuses[rowId]?.certificateEmailStatus === "Failed") return "Failed";
  return "Manual Required";
}

function formatActivityTime(value) {
  if (!value) return "Pending schedule";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function EmailCenterPage({
  students,
  classes,
  assignments,
  certificates = [],
  onUploadCertificate,
}) {
  const [selectedPreview, setSelectedPreview] = useState(null);
  const [statuses, setStatuses] = useState(() => getEmailStatuses());
  const [activityLog, setActivityLog] = useState(() => getEmailActivityLog());
  const [certificateMessage, setCertificateMessage] = useState({});
  const [workflowMessage, setWorkflowMessage] = useState({});
  const [sendingKey, setSendingKey] = useState("");
  const [schedulerDebug, setSchedulerDebug] = useState({
    mode: "Not Running",
    lastCheckedAt: null,
    pendingCount: 0,
    nextEmailDue: null,
    lastError: null,
  });
  const previewSectionRef = useRef(null);

  useEffect(() => {
    if (selectedPreview) {
      previewSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedPreview]);

  useEffect(() => {
    let active = true;

    const refreshScheduledStatuses = async () => {
      try {
        const [nextStatuses, debug] = await Promise.all([
          refreshScheduledEmailStatuses(),
          getEmailSchedulerDebug(),
        ]);
        if (active) {
          setStatuses(nextStatuses);
          setActivityLog(getEmailActivityLog());
          setSchedulerDebug(debug);
        }
      } catch (error) {
        if (active) {
          setSchedulerDebug((current) => ({
            ...current,
            mode: "Not Running",
            lastError: error.message,
          }));
        }
        // Keep displaying locally cached status while the backend is offline.
      }
    };

    void refreshScheduledStatuses();
    const timer = window.setInterval(refreshScheduledStatuses, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const emailRows = useMemo(
    () =>
      assignments.map((assignment) => {
        const student = students.find(
          (item) => String(item.id) === String(assignment.studentId)
        );
        const classItem = classes.find(
          (item) => String(item.id) === String(assignment.classId)
        );

        return {
          id: assignment.id,
          student: student || {
            firstName: assignment.studentName || "Unknown",
            lastName: "Student",
            email: "",
            language: assignment.language || "English",
            course: assignment.course,
          },
          classItem,
          studentName:
            assignment.studentName ||
            (student ? `${student.firstName} ${student.lastName}` : "Unknown Student"),
          studentEmail: student?.email || "No email on file",
          className: assignment.className || classItem?.className || "Unknown Class",
          classDateTime: formatClassDateTime(classItem),
          language: student?.language || classItem?.language || "English",
          assignmentStatus: assignment.status || "Not Started",
          completionDate: assignment.completionDate || null,
        };
      }),
    [assignments, classes, students]
  );

  const showPreview = (emailConfig, row) => {
    const generatedEmail = emailConfig.generateEmail(row);

    setSelectedPreview({
      to: row.studentEmail,
      subject: generatedEmail.subject,
      body: generatedEmail.body,
      emailType: emailConfig.title,
    });
  };

  const showAccountPreview = (student) => {
    const generatedEmail = generateAccountCreatedEmail(student);
    setSelectedPreview({
      to: student.email || "No email on file",
      subject: generatedEmail.subject,
      body: generatedEmail.body,
      emailType: "Account Created Email",
    });
  };

  const refreshEmailData = () => {
    setStatuses(getEmailStatuses());
    setActivityLog(getEmailActivityLog());
  };

  const resendAccountEmail = async (student) => {
    const key = `account-${student.id}`;
    setSendingKey(key);
    setWorkflowMessage((messages) => ({ ...messages, [key]: null }));
    try {
      await sendAccountCreatedEmail(student);
      const status = getEmailStatuses()[`student-${student.id}`]?.accountEmailStatus;
      setWorkflowMessage((messages) => ({
        ...messages,
        [key]: status === "Simulated"
          ? "Demo mode: email simulated, not sent."
          : "Account email sent successfully.",
      }));
    } catch (error) {
      setWorkflowMessage((messages) => ({ ...messages, [key]: `Account email failed: ${error.message}` }));
    } finally {
      refreshEmailData();
      setSendingKey("");
    }
  };

  const sendClassEmailNow = async (emailConfig, row) => {
    const key = `${emailConfig.key}-${row.id}`;
    setSendingKey(key);
    setWorkflowMessage((messages) => ({ ...messages, [key]: null }));
    try {
      if (emailConfig.key === "reminder") {
        await sendClassReminderNow(row.student, row.classItem, row.id);
      } else {
        await sendStartingSoonNow(row.student, row.classItem, row.id);
      }
      const statusField = emailConfig.statusField;
      const status = getEmailStatuses()[row.id]?.[statusField];
      setWorkflowMessage((messages) => ({
        ...messages,
        [key]: status === "Simulated"
          ? "Demo mode: email simulated, not sent."
          : "Email sent successfully.",
      }));
    } catch (error) {
      setWorkflowMessage((messages) => ({ ...messages, [key]: `Email failed: ${error.message}` }));
    } finally {
      refreshEmailData();
      setSendingKey("");
    }
  };

  const scheduleTestInOneMinute = async (emailConfig, row) => {
    const key = `test-${emailConfig.key}-${row.id}`;
    setSendingKey(key);
    setWorkflowMessage((messages) => ({ ...messages, [key]: null }));
    try {
      await scheduleEmailTest(emailConfig.key, row.student, row.classItem, row.id);
      const [nextStatuses, debug] = await Promise.all([
        refreshScheduledEmailStatuses(),
        getEmailSchedulerDebug(),
      ]);
      setStatuses(nextStatuses);
      setActivityLog(getEmailActivityLog());
      setSchedulerDebug(debug);
      setWorkflowMessage((messages) => ({
        ...messages,
        [key]: `${emailConfig.key === "reminder" ? "Reminder" : "Starting soon"} test scheduled for one minute from now.`,
      }));
    } catch (error) {
      setWorkflowMessage((messages) => ({ ...messages, [key]: `Scheduling failed: ${error.message}` }));
    } finally {
      setSendingKey("");
    }
  };

  const showCompletionPreview = (row) => {
    if (row.assignmentStatus !== "Completed") {
      setSelectedPreview({
        to: row.studentEmail,
        subject: "Completion email preview unavailable",
        body: "Mark this assignment Completed before previewing the completion/certificate email.",
        emailType: "Completion / Certificate Email",
        blocked: true,
      });
      return;
    }

    const generatedEmail = generateCompletionEmail(row.student, row.classItem);

    setSelectedPreview({
      to: row.studentEmail,
      subject: generatedEmail.subject,
      body: generatedEmail.body,
      emailType: "Completion / Certificate Email",
    });
  };

  const handleCertificateUpload = async (row, file) => {
    if (!file) return;

    if (row.assignmentStatus !== "Completed") {
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: "Mark assignment completed before uploading certificate.",
      }));
      return;
    }

    try {
      await onUploadCertificate({
        studentId: row.student.id,
        classId: row.classItem?.id || row.id,
        assignmentId: row.id,
        courseName: row.classItem?.courseType || row.student.course || row.className,
        completionDate: row.completionDate,
        file,
      });
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: `Certificate uploaded for ${row.studentName}.`,
      }));
    } catch (error) {
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: error.message,
      }));
    }
  };

  const sendCertificateEmail = async (row) => {
    const certificate = certificates.find(
      (item) =>
        String(item.studentId) === String(row.student.id) &&
        String(item.classId) === String(row.classItem?.id || row.id)
    );

    if (row.assignmentStatus !== "Completed") {
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: "Complete assignment before preparing completion email.",
      }));
      return;
    }

    if (!certificate) {
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: "Upload certificate before sending.",
      }));
      return;
    }

    const key = `certificate-${row.id}`;
    setSendingKey(key);
    try {
      const result = await sendCertificateCompletionEmail(row.student, row.classItem, row.id, certificate);
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: result.message,
      }));
      showCompletionPreview(row);
    } catch (error) {
      setCertificateMessage((currentMessages) => ({
        ...currentMessages,
        [row.id]: `Certificate email failed: ${error.message}`,
      }));
    } finally {
      refreshEmailData();
      setSendingKey("");
    }
  };

  return (
    <div>
      <div className="section-heading">
        <div>
          <h1>Email Center</h1>
          <p>Review automated messages and manually send completed-course certificates.</p>
        </div>
      </div>

      <section className="content-card email-scheduler-debug-card">
        <div className="section-heading">
          <div>
            <h2>Email Scheduler Debug</h2>
            <p>Live backend scheduler state. Refreshes every 15 seconds.</p>
          </div>
          <span className="status-pill">{schedulerDebug.mode}</span>
        </div>
        <div className="email-scheduler-debug-grid">
          <div><span>Scheduler mode</span><strong>{schedulerDebug.mode}</strong></div>
          <div><span>Last checked time</span><strong>{formatActivityTime(schedulerDebug.lastCheckedAt)}</strong></div>
          <div><span>Pending scheduled emails</span><strong>{schedulerDebug.pendingCount ?? 0}</strong></div>
          <div><span>Next email due</span><strong>{formatActivityTime(schedulerDebug.nextEmailDue)}</strong></div>
          <div><span>Last scheduler error</span><strong>{schedulerDebug.lastError || "None"}</strong></div>
        </div>
      </section>

      <section className="content-card account-email-status-card">
        <div className="section-heading">
          <div>
            <h2>Account Email Automation</h2>
            <p>Account emails are generated automatically when students are created.</p>
          </div>
        </div>
        {students.length ? (
          <div className="account-email-status-list">
            {students.map((student) => (
              <article key={student.id}>
                <div>
                  <strong>{student.firstName} {student.lastName}</strong>
                  <span>{student.email || "No email on file"}</span>
                </div>
                <span className="status-pill">
                  {statuses[`student-${student.id}`]?.accountEmailStatus || "Pending"}
                </span>
                <div className="account-email-actions">
                  <button type="button" onClick={() => showAccountPreview(student)}>
                    Preview Account Email
                  </button>
                  <button
                    type="button"
                    onClick={() => resendAccountEmail(student)}
                    disabled={sendingKey === `account-${student.id}` || !student.email}
                  >
                    {sendingKey === `account-${student.id}` ? "Sending..." : "Send Account Email Again"}
                  </button>
                </div>
                {workflowMessage[`account-${student.id}`] && (
                  <p className={workflowMessage[`account-${student.id}`].startsWith("Account email sent") ? "email-success account-email-message" : "email-warning account-email-message"}>
                    {workflowMessage[`account-${student.id}`]}
                  </p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-state">Create a student to start account email automation.</p>
        )}
      </section>

      {emailRows.length === 0 ? (
        <div className="content-card">
          <p className="empty-state">Assign a student to a class to preview email templates.</p>
        </div>
      ) : (
        <div className="email-workflow-list">
          {emailRows.map((row) => {
            const certificate = certificates.find(
              (item) =>
                String(item.studentId) === String(row.student.id) &&
                String(item.classId) === String(row.classItem?.id || row.id)
            );
            const completionStatus = getCompletionStatus(
              statuses,
              row.id,
              certificate,
              row.assignmentStatus
            );
            const assignmentCompleted = row.assignmentStatus === "Completed";
            const certificateEmailSent =
              ["Sent", "Simulated"].includes(statuses[row.id]?.certificateEmailStatus);

            return (
              <section className="content-card email-workflow-card" key={row.id}>
                <div className="email-student-summary">
                  <div>
                    <h2>{row.studentName}</h2>
                    <p>{row.studentEmail}</p>
                  </div>
                  <div>
                    <span>{row.className}</span>
                    <strong>{row.classDateTime}</strong>
                  </div>
                  <div>
                    <span>Language</span>
                    <strong>{row.language}</strong>
                  </div>
                  <div>
                    <span>Course Progress</span>
                    <strong>{row.assignmentStatus}</strong>
                  </div>
                </div>

                <div className="email-flow-grid">
                  {automationEmails.map((emailConfig) => (
                    <div className="email-flow-panel" key={emailConfig.key}>
                      <div className="email-flow-heading">
                        <div>
                          <h3>{emailConfig.title}</h3>
                          <p>
                            {emailConfig.scheduleField
                              ? `Scheduled for ${formatActivityTime(
                                  statuses[emailConfig.getStatusId(row)]?.[
                                    emailConfig.scheduleField
                                  ]
                                )}`
                              : "Sent automatically when the account was created"}
                          </p>
                        </div>
                        <span className="status-pill">
                          {getAutomationStatus(statuses, emailConfig, row)}
                        </span>
                      </div>

                      <div className="email-flow-actions">
                        <button type="button" onClick={() => showPreview(emailConfig, row)}>
                          {emailConfig.previewLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => sendClassEmailNow(emailConfig, row)}
                          disabled={sendingKey === `${emailConfig.key}-${row.id}` || !row.student?.email}
                        >
                          {sendingKey === `${emailConfig.key}-${row.id}`
                            ? "Sending..."
                            : emailConfig.key === "reminder" ? "Send Reminder Now" : "Send Starting Soon Now"}
                        </button>
                        <button
                          type="button"
                          onClick={() => scheduleTestInOneMinute(emailConfig, row)}
                          disabled={sendingKey === `test-${emailConfig.key}-${row.id}` || !row.student?.email}
                        >
                          {sendingKey === `test-${emailConfig.key}-${row.id}`
                            ? "Scheduling..."
                            : emailConfig.key === "reminder"
                              ? "Schedule Reminder Test In 1 Minute"
                              : "Schedule Starting Soon Test In 1 Minute"}
                        </button>
                      </div>
                      {workflowMessage[`${emailConfig.key}-${row.id}`] && (
                        <p className={workflowMessage[`${emailConfig.key}-${row.id}`].startsWith("Email sent") ? "email-success" : "email-warning"}>
                          {workflowMessage[`${emailConfig.key}-${row.id}`]}
                        </p>
                      )}
                      {workflowMessage[`test-${emailConfig.key}-${row.id}`] && (
                        <p className={workflowMessage[`test-${emailConfig.key}-${row.id}`].startsWith("Scheduling failed") ? "email-warning" : "email-success"}>
                          {workflowMessage[`test-${emailConfig.key}-${row.id}`]}
                        </p>
                      )}
                      {getAutomationStatus(statuses, emailConfig, row) === "Invalid schedule date" && (
                        <p className="email-warning">Invalid schedule date</p>
                      )}
                    </div>
                  ))}

                  <div className="email-flow-panel certificate-flow-panel">
                    <div className="email-flow-heading">
                      <div>
                        <h3>Certificate Email</h3>
                        <p>Certificate PDF for this student and class</p>
                      </div>
                      <span className="status-pill">{completionStatus}</span>
                    </div>

                    <p className="certificate-note">
                      {certificate
                        ? `Uploaded: ${certificate.fileName} - Completed ${certificate.completionDate}`
                        : "Upload certificate before sending."}
                    </p>

                    {!assignmentCompleted && (
                      <p className="email-warning">Mark assignment completed before uploading a certificate.</p>
                    )}

                    {certificateMessage[row.id] && (
                      <p
                        className={certificateMessage[row.id].includes("failed") || !certificate || !assignmentCompleted ? "email-warning" : "email-success"}
                      >
                        {certificateMessage[row.id]}
                      </p>
                    )}

                    <label className="certificate-date-field">
                      <span>Completion Date</span>
                      <strong>{row.completionDate || "Complete assignment first"}</strong>
                    </label>

                    <div className="email-flow-actions certificate-actions">
                      <button
                        type="button"
                        onClick={() => showCompletionPreview(row)}
                      >
                        Preview Completion Email
                      </button>
                      <label className={`certificate-upload-button ${!assignmentCompleted ? "disabled" : ""}`}>
                        Upload Certificate
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          disabled={!assignmentCompleted}
                          onChange={(event) =>
                            handleCertificateUpload(row, event.target.files?.[0])
                          }
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => sendCertificateEmail(row)}
                        disabled={!assignmentCompleted || !certificate || certificateEmailSent || sendingKey === `certificate-${row.id}`}
                      >
                        {sendingKey === `certificate-${row.id}` ? "Sending..." : certificateEmailSent ? "Certificate Email Sent" : "Send Certificate Email"}
                      </button>
                    </div>

                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <section className="content-card email-activity-card">
        <div className="section-heading">
          <div>
            <h2>Email Activity Log</h2>
            <p>Automatic schedules and manual certificate sends recorded locally.</p>
          </div>
        </div>

        {activityLog.length ? (
          <div className="email-activity-list">
            {activityLog.map((activity) => (
              <article key={activity.id}>
                <span className="email-activity-dot" />
                <div>
                  <strong>{activity.type} · {activity.studentName || "Student"}</strong>
                  <p>{activity.description}</p>
                  {activity.scheduledFor && (
                    <small>Scheduled: {formatActivityTime(activity.scheduledFor)}</small>
                  )}
                </div>
                <div className="email-activity-meta">
                  <span className="status-pill">{activity.status}</span>
                  <time>{formatActivityTime(activity.timestamp)}</time>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-state">Email automation activity will appear here.</p>
        )}
      </section>

      <div ref={previewSectionRef} className="content-card email-preview-card">
        <div className="section-heading">
          <div>
            <h2>Email Preview</h2>
            <p>Preview only. Demo send actions are simulated unless explicitly enabled.</p>
          </div>
        </div>

        {selectedPreview ? (
          <div className="email-preview-box">
            <p>
              <strong>Type:</strong> {selectedPreview.emailType}
            </p>
            <p>
              <strong>To:</strong> {selectedPreview.to}
            </p>
            <p>
              <strong>Subject:</strong> {selectedPreview.subject}
            </p>
            {selectedPreview.blocked ? (
              <div className="email-warning" role="status">
                {selectedPreview.body}
              </div>
            ) : (
              <pre>{selectedPreview.body}</pre>
            )}
          </div>
        ) : (
          <p className="empty-state">Choose a preview action to see the email subject and body.</p>
        )}
      </div>
    </div>
  );
}

export default EmailCenterPage;
