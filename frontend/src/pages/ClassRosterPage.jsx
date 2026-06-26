import { useEffect, useMemo, useState } from "react";
import {
  getEmailStatuses,
  refreshScheduledEmailStatuses,
  sendCertificateCompletionEmail,
  sendClassReminderNow,
  sendStartingSoonNow,
} from "../services/emailService";
import { attendanceCheckInTime, attendanceStatus as getAttendanceStatus } from "../services/attendanceService";
import ClassJoinControls from "../components/ClassJoinControls";

function formatCheckInTime(value) {
  if (!value) return "Not checked in";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
}

function formatDateTime(classItem) {
  if (!classItem?.date && !classItem?.time) return "Not scheduled";
  const dateTime = new Date(`${classItem.date || "1970-01-01"}T${classItem.time || "00:00"}`);
  if (Number.isNaN(dateTime.getTime())) {
    return [classItem.date, classItem.time].filter(Boolean).join(" at ");
  }
  return dateTime.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function findCertificate(certificates, assignment) {
  return certificates.find(
    (certificate) =>
      String(certificate.assignmentId) === String(assignment.id) ||
      (String(certificate.studentId) === String(assignment.studentId) &&
        String(certificate.classId) === String(assignment.classId))
  );
}

function Status({ value, error }) {
  return (
    <div className="roster-status-cell">
      <span className="status-pill">{value || "Pending"}</span>
      {value === "Failed" && error && <small title={error}>{error}</small>}
    </div>
  );
}

function ClassRosterPage({
  classes = [],
  assignments = [],
  certificates = [],
  attendance = {},
  selectedClassId = "",
  onSelectedClassChange,
  onUpdateAttendance,
  onUpdateAssignmentStatus,
  onUploadCertificate,
  onOpenStudentPortal,
  onJoinClass,
  currentRole,
}) {
  const [emailStatuses, setEmailStatuses] = useState(() => getEmailStatuses());
  const [actionState, setActionState] = useState({});

  useEffect(() => {
    let active = true;
    refreshScheduledEmailStatuses()
      .then((statuses) => active && setEmailStatuses(statuses))
      .catch(() => active && setEmailStatuses(getEmailStatuses()));
    return () => {
      active = false;
    };
  }, []);

  const effectiveClassId = classes.some(
    (item) => String(item.id) === String(selectedClassId)
  )
    ? selectedClassId
    : String(classes[0]?.id || "");
  const selectedClass = classes.find(
    (item) => String(item.id) === String(effectiveClassId)
  );
  const roster = useMemo(
    () =>
      assignments.filter(
        (assignment) => String(assignment.classId) === String(effectiveClassId)
      ),
    [assignments, effectiveClassId]
  );

  const completedCount = roster.filter(
    (assignment) => assignment.status === "Completed" || assignment.completionStatus === "Completed"
  ).length;
  const attendanceCount = roster.filter(
    (assignment) => getAttendanceStatus(attendance[assignment.id]) === "Present"
  ).length;
  const certificateCount = roster.filter((assignment) =>
    findCertificate(certificates, assignment)
  ).length;

  const setMessage = (assignmentId, message, type = "success") => {
    setActionState((current) => ({
      ...current,
      [assignmentId]: { busy: "", message, type },
    }));
  };

  const runEmailAction = async (assignment, kind, action) => {
    setActionState((current) => ({
      ...current,
      [assignment.id]: { busy: kind, message: "", type: "success" },
    }));
    try {
      await action();
      setMessage(assignment.id, "Email sent successfully.");
    } catch (error) {
      setMessage(assignment.id, `Email failed: ${error.message}`, "error");
    } finally {
      setEmailStatuses(getEmailStatuses());
    }
  };

  const markPresent = async (assignment) => {
    const existing = attendance[assignment.id] || {};
    onUpdateAttendance?.((current) => ({ ...current, [assignment.id]: {
      ...existing,
      assignmentId: assignment.id,
      studentId: assignment.studentId,
      classId: assignment.classId,
      attendanceStatus: "Present",
    } }));
    const status = assignment.status || assignment.completionStatus || "Not Started";
    if (status === "Not Started") await onUpdateAssignmentStatus?.(assignment.id, "In Progress");
    setMessage(assignment.id, "Attendance marked Present.");
  };

  const markAttendance = (assignment, status) => {
    const existing = attendance[assignment.id] || {};
    onUpdateAttendance?.((current) => ({ ...current, [assignment.id]: {
      ...existing,
      assignmentId: assignment.id,
      studentId: assignment.studentId,
      classId: assignment.classId,
      attendanceStatus: status,
    } }));
    setMessage(assignment.id, `Attendance marked ${status}.`);
  };

  const uploadCertificate = async (assignment, file) => {
    if (!file) return;
    setActionState((current) => ({
      ...current,
      [assignment.id]: { busy: "certificate-upload", message: "", type: "success" },
    }));
    try {
      await onUploadCertificate?.({
        studentId: assignment.studentId,
        classId: assignment.classId,
        assignmentId: assignment.id,
        courseName: selectedClass?.courseType || assignment.course || assignment.className,
        completionDate: assignment.completionDate,
        file,
      });
      setMessage(assignment.id, `Certificate uploaded: ${file.name}`);
    } catch (error) {
      setMessage(assignment.id, error.message, "error");
    }
  };

  return (
    <div className="class-roster-page">
      <div className="section-heading roster-heading">
        <div>
          <h1>Class Roster</h1>
          <p>Manage attendance, completion, certificates, and class communications.</p>
        </div>
        <label className="roster-class-select" htmlFor="roster-class">
          <span>Select Class</span>
          <select
            id="roster-class"
            value={effectiveClassId}
            onChange={(event) => onSelectedClassChange?.(event.target.value)}
          >
            {!classes.length && <option value="">No classes available</option>}
            {classes.map((classItem) => (
              <option key={classItem.id} value={classItem.id}>
                {classItem.className}{classItem.seriesId ? ` — Session ${classItem.sessionNumber} — ${classItem.date}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {selectedClass ? (
        <>
          <section className="content-card roster-summary-card">
            <div><span>Instructor</span><strong>{selectedClass.instructor || "Not assigned"}</strong></div>
            <div><span>Date / time</span><strong>{formatDateTime(selectedClass)}</strong></div>
            <div><span>Course</span><strong>{selectedClass.courseType || "Not specified"}</strong></div>
            <div><span>Total enrolled</span><strong>{roster.length}</strong></div>
            <div><span>Completed</span><strong>{completedCount}</strong></div>
            <div><span>Attendance</span><strong>{attendanceCount}</strong></div>
            <div><span>Certificates uploaded</span><strong>{certificateCount}</strong></div>
            {(currentRole === "Admin" || currentRole === "Instructor") && (
              <div><span>Classroom</span><ClassJoinControls session={selectedClass} role={currentRole} onJoin={onJoinClass} /></div>
            )}
          </section>

          <section className="content-card roster-table-card">
            <div className="roster-table-scroll">
              <table className="roster-table">
                <thead>
                  <tr>
                    <th>Student name</th><th>Email</th><th>Phone</th><th>Preferred language</th>
                    <th>Attendance</th><th>Check-in time</th><th>Completion</th><th>Account email</th>
                    <th>Reminder email</th><th>Starting soon email</th><th>Certificate</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {!roster.length ? (
                    <tr><td colSpan="12" className="empty-table-cell">No students are assigned to this class.</td></tr>
                  ) : roster.map((assignment) => {
                    const student = assignment.student;
                    const classItem = assignment.classItem || selectedClass;
                    const completionStatus = assignment.status || assignment.completionStatus || "Not Started";
                    const attendanceRecord = attendance[assignment.id];
                    const attendanceStatus = getAttendanceStatus(attendanceRecord);
                    const certificate = findCertificate(certificates, assignment);
                    const accountStatus = emailStatuses[`student-${assignment.studentId}`] || {};
                    const assignmentEmails = emailStatuses[assignment.id] || {};
                    const state = actionState[assignment.id] || {};
                    const completed = completionStatus === "Completed";
                    return (
                      <tr key={assignment.id}>
                        <td><strong>{assignment.studentName}</strong></td>
                        <td>{student?.email || "No email on file"}</td>
                        <td>{student?.phone || "Not provided"}</td>
                        <td>{student?.language || assignment.language || classItem?.language || "English"}</td>
                        <td><Status value={attendanceStatus} /></td>
                        <td>{formatCheckInTime(attendanceCheckInTime(attendanceRecord))}</td>
                        <td><Status value={completionStatus} /></td>
                        <td><Status value={accountStatus.accountEmailStatus} error={accountStatus.accountEmailError} /></td>
                        <td><Status value={assignmentEmails.reminderEmailStatus} error={assignmentEmails.reminderEmailError} /></td>
                        <td><Status value={assignmentEmails.startingSoonEmailStatus} error={assignmentEmails.startingSoonEmailError} /></td>
                        <td><Status value={certificate ? "Uploaded" : "Not uploaded"} /></td>
                        <td className="roster-actions-cell">
                          <div className="roster-actions">
                            <button type="button" onClick={() => markPresent(assignment)}>Mark Present</button>
                            <button type="button" onClick={() => markAttendance(assignment, "Absent")}>Mark Absent</button>
                            <button type="button" onClick={() => markAttendance(assignment, "Excused")}>Excuse</button>
                            <button type="button" disabled={completed} onClick={async () => { await onUpdateAssignmentStatus?.(assignment.id, "Completed"); setMessage(assignment.id, "Student marked Completed."); }}>Mark Completed</button>
                            <label className={`roster-upload-button ${!completed ? "disabled" : ""}`}>
                              {state.busy === "certificate-upload" ? "Uploading..." : "Upload Certificate"}
                              <input type="file" accept="application/pdf,.pdf" disabled={!completed || Boolean(state.busy)} onChange={(event) => uploadCertificate(assignment, event.target.files?.[0])} />
                            </label>
                            <button type="button" disabled={!student?.email || Boolean(state.busy)} onClick={() => runEmailAction(assignment, "reminder", () => sendClassReminderNow(student, classItem, assignment.id))}>Send Reminder Now</button>
                            <button type="button" disabled={!student?.email || Boolean(state.busy)} onClick={() => runEmailAction(assignment, "starting-soon", () => sendStartingSoonNow(student, classItem, assignment.id))}>Send Starting Soon Now</button>
                            <button type="button" disabled={!student?.email || !completed || !certificate || Boolean(state.busy)} onClick={() => runEmailAction(assignment, "certificate-email", () => sendCertificateCompletionEmail(student, classItem, assignment.id, certificate))}>Send Certificate Email</button>
                            <button type="button" onClick={() => onOpenStudentPortal?.(assignment.studentId)}>Open Student Portal Preview</button>
                          </div>
                          {state.message && <p className={state.type === "error" ? "email-warning roster-action-message" : "email-success roster-action-message"} role="status">{state.message}</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="content-card"><p className="empty-state">Create a class, then assign students to open its roster.</p></section>
      )}
    </div>
  );
}

export default ClassRosterPage;
