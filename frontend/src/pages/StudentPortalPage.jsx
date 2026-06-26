import { useEffect, useMemo, useState } from "react";
import { languageOptions } from "../data/demoData";
import { translateText } from "../services/translationService";
import { attendanceCheckInTime } from "../services/attendanceService";
import ClassJoinControls from "../components/ClassJoinControls";

const CAPTION_SAMPLE = "Welcome to Green Light Drivers.";

function formatDate(date, includeWeekday = false) {
  if (!date) return "To be scheduled";
  const value = new Date(`${String(date).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(value.getTime())) return date;
  return value.toLocaleDateString([], {
    ...(includeWeekday ? { weekday: "short" } : {}),
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(time) {
  if (!time) return "TBD";
  const value = new Date(`2026-01-01T${time}`);
  if (Number.isNaN(value.getTime())) return time;
  return value.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function getStatusClass(status) {
  return String(status || "scheduled").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function formatCheckInTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function isUpcomingOrCurrent(classItem) {
  if (!classItem.date) return true;
  const classDate = new Date(`${String(classItem.date).slice(0, 10)}T23:59:59`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return !Number.isNaN(classDate.getTime()) && classDate >= today;
}

function StudentPortalPage({
  student,
  assignments = [],
  certificates = [],
  attendance = {},
  onSaveLanguage,
  onCheckIn,
  onJoinClass,
  isPreviewMode = false,
  onBack,
  onReturnToStaffDashboard,
  onSignOut,
}) {
  const savedLanguage = student?.language || "English";
  const [selectedLanguage, setSelectedLanguage] = useState(savedLanguage);
  const [saveMessage, setSaveMessage] = useState("");
  const [translatedPreview, setTranslatedPreview] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [isTranslating, setIsTranslating] = useState(false);
  const [checkInState, setCheckInState] = useState({});

  const studentClasses = useMemo(
    () =>
      assignments
        .filter((assignment) => assignment.classItem)
        .map((assignment) => ({
          ...assignment.classItem,
          assignmentId: assignment.id,
          assignmentStatus: assignment.status || "Not Started",
          completionDate: assignment.completionDate || null,
          studentId: assignment.studentId,
          classId: assignment.classId,
        }))
        .sort((first, second) =>
          `${first.date || "9999-12-31"}T${first.time || "23:59"}`.localeCompare(
            `${second.date || "9999-12-31"}T${second.time || "23:59"}`
          )
        ),
    [assignments]
  );
  const studentCertificates = useMemo(
    () =>
      certificates.filter(
        (certificate) => String(certificate.studentId) === String(student?.id)
      ),
    [certificates, student?.id]
  );
  const upcomingClasses = studentClasses
    .filter(
      (item) =>
        item.assignmentStatus !== "Completed" && item.status !== "Cancelled"
    )
    .slice(0, 3);
  const completedAssignments = assignments.filter(
    (assignment) => assignment.status === "Completed"
  );

  const notifications = useMemo(() => {
    if (!student) return [];
    const items = [
      {
        id: `account-${student.id}`,
        type: "Account Created",
        detail: "Your Green Light Drivers student account is active.",
        date: student.createdAt ? formatDate(student.createdAt) : "Account",
      },
    ];

    assignments.forEach((assignment) => {
      items.push({
        id: `assignment-${assignment.id}`,
        type: "Class Assigned",
        detail: `You were assigned to ${assignment.className}.`,
        date: assignment.classItem?.date ? formatDate(assignment.classItem.date) : "Assigned",
      });
    });

    const nextClass = upcomingClasses[0];
    if (nextClass) {
      items.push({
        id: `reminder-${nextClass.id}`,
        type: "Upcoming Class Reminder",
        detail: `${nextClass.className} is scheduled for ${formatDate(nextClass.date)} at ${formatTime(nextClass.time)}.`,
        date: formatDate(nextClass.date),
      });
    }

    studentClasses
      .filter((classItem) => classItem.assignmentStatus === "Completed")
      .forEach((classItem) => {
        items.push({
          id: `completed-${classItem.id}`,
          type: "Course Completed",
          detail: `${classItem.className} was marked complete.`,
          date: classItem.completionDate
            ? formatDate(classItem.completionDate)
            : "Completed",
        });
      });

    return items;
  }, [assignments, student, studentClasses, upcomingClasses]);

  useEffect(() => {
    let isCurrent = true;

    async function updatePreview() {
      setPreviewError("");
      if (savedLanguage === "English") {
        setTranslatedPreview(CAPTION_SAMPLE);
        setIsTranslating(false);
        return;
      }

      setIsTranslating(true);
      try {
        const translation = await translateText(CAPTION_SAMPLE, savedLanguage);
        if (isCurrent) setTranslatedPreview(translation);
      } catch {
        if (isCurrent) {
          setTranslatedPreview("");
          setPreviewError("Translation preview is unavailable while the translation backend is offline.");
        }
      } finally {
        if (isCurrent) setIsTranslating(false);
      }
    }

    updatePreview();
    return () => {
      isCurrent = false;
    };
  }, [savedLanguage]);

  const saveLanguage = async () => {
    if (!student?.id) {
      setSaveMessage("Unable to save a language without a student record.");
      return;
    }
    const saved = await onSaveLanguage?.(student.id, selectedLanguage);
    setSaveMessage(
      saved
        ? `Language preference saved as ${selectedLanguage}.`
        : "Language preference could not be saved."
    );
  };

  const checkIntoClass = async (classItem) => {
    setCheckInState((current) => ({ ...current, [classItem.assignmentId]: { busy: true, error: "" } }));
    try {
      await onCheckIn?.({
        id: classItem.assignmentId,
        studentId: classItem.studentId,
        classId: classItem.classId,
        status: classItem.assignmentStatus,
      });
      setCheckInState((current) => ({ ...current, [classItem.assignmentId]: { busy: false, error: "" } }));
    } catch (error) {
      setCheckInState((current) => ({ ...current, [classItem.assignmentId]: { busy: false, error: error.message } }));
    }
  };

  if (!student) {
    return (
      <div className="student-portal-page">
        <section className="student-portal-card portal-missing-student">
          <h1>Student record unavailable</h1>
          <p>Sign in with a student User ID after an administrator creates the student account.</p>
          <button className="secondary-action" onClick={onBack}>Back</button>
          {isPreviewMode && (
            <button className="secondary-action" onClick={onReturnToStaffDashboard}>
              Return to Staff Dashboard
            </button>
          )}
          <button className="secondary-action" onClick={onSignOut}>Sign Out</button>
        </section>
      </div>
    );
  }

  const courseName = assignments[0]?.course || student.course || "Not assigned";

  return (
    <div className="student-portal-page">
      <header className="student-portal-header">
        <div>
          <p className="student-portal-kicker">Student Portal</p>
          <h1>Welcome back, {student.firstName}</h1>
          <p>Everything you need for your Green Light Drivers course, all in one place.</p>
        </div>
        <div className="student-header-actions">
          {isPreviewMode && <span className="preview-mode-badge">Preview Mode</span>}
          <span className="student-account-badge">{student.status || "Active"} student</span>
          {isPreviewMode && (
            <button className="return-to-staff-button" onClick={onReturnToStaffDashboard}>
              Return to Staff Dashboard
            </button>
          )}
          <button className="secondary-action" onClick={onBack}>Back</button>
          <button className="secondary-action" onClick={onSignOut}>Sign Out</button>
        </div>
      </header>

      <main className="student-portal-sections">
        <section className="student-portal-card profile-card">
          <div className="portal-section-heading">
            <div><span className="section-number">01</span><h2>My Profile</h2></div>
            <p>Your student account details.</p>
          </div>
          <div className="profile-details">
            <div><span>First Name</span><strong>{student.firstName || "Not provided"}</strong></div>
            <div><span>Last Name</span><strong>{student.lastName || "Not provided"}</strong></div>
            <div><span>Email</span><strong>{student.email || "Not provided"}</strong></div>
            <div><span>Phone</span><strong>{student.phone || "Not provided"}</strong></div>
            <div><span>Preferred Language</span><strong>{savedLanguage}</strong></div>
            <div><span>Assigned Course</span><strong>{courseName}</strong></div>
          </div>
        </section>

        <section className="student-portal-card classes-card">
          <div className="portal-section-heading">
            <div><span className="section-number">02</span><h2>My Classes</h2></div>
            <p>{studentClasses.length} assigned {studentClasses.length === 1 ? "class" : "classes"}.</p>
          </div>
          {studentClasses.length ? (
            <div className="student-class-list">
              {studentClasses.map((classItem, index) => {
                const attendanceRecord = attendance[classItem.assignmentId];
                const checkedInTime = attendanceCheckInTime(attendanceRecord);
                const isCheckedIn = Boolean(checkedInTime);
                const canCheckIn = isUpcomingOrCurrent(classItem) &&
                  classItem.assignmentStatus !== "Completed" &&
                  !["Cancelled", "Ended", "Completed"].includes(classItem.status);
                const state = checkInState[classItem.assignmentId] || {};
                return <article className="student-class-row" key={classItem.assignmentId || classItem.id || index}>
                  <div className="class-main-info"><strong>{classItem.className}</strong><span>{classItem.seriesId ? `Session ${classItem.sessionNumber} of ${classItem.sessionCount} · ` : ""}{classItem.instructor || "Instructor to be assigned"}</span></div>
                  <div><span className="mobile-label">Date</span>{formatDate(classItem.date, true)}</div>
                  <div><span className="mobile-label">Time</span>{formatTime(classItem.time)}</div>
                  <span className={`student-status ${getStatusClass(classItem.assignmentStatus)}`}>{classItem.assignmentStatus}</span>
                  <div className="student-class-actions">
                    {isCheckedIn ? (
                      <p className="checked-in-message">Checked in at {formatCheckInTime(checkedInTime)}</p>
                    ) : canCheckIn ? (
                      <button className="check-in-button" onClick={() => checkIntoClass(classItem)} disabled={state.busy}>
                        {state.busy ? "Checking in..." : "Check In"}
                      </button>
                    ) : (
                      <p className="not-checked-in-message">Not checked in</p>
                    )}
                    {state.error && <p className="check-in-error" role="alert">{state.error}</p>}
                    <ClassJoinControls
                      session={classItem}
                      role="Student"
                      onJoin={onJoinClass}
                      disabled={classItem.assignmentStatus === "Completed" || classItem.status === "Cancelled"}
                    />
                  </div>
                </article>;
              })}
            </div>
          ) : <p className="portal-empty-state">No classes are assigned to your student record yet.</p>}
        </section>

        <section className="student-portal-card schedule-card">
          <div className="portal-section-heading">
            <div><span className="section-number">03</span><h2>My Schedule</h2></div>
            <p>Your next scheduled sessions.</p>
          </div>
          {upcomingClasses.length ? (
            <div className="student-schedule-grid">
              {upcomingClasses.map((classItem) => {
                const dateValue = new Date(`${classItem.date}T12:00:00`);
                return (
                  <article className="schedule-preview-card" key={`schedule-${classItem.id}`}>
                    <div className="schedule-date-block"><strong>{dateValue.toLocaleDateString([], { day: "2-digit" })}</strong><span>{dateValue.toLocaleDateString([], { month: "short" })}</span></div>
                    <div><span className="schedule-time">{formatTime(classItem.time)}</span><h3>{classItem.className}</h3><p>With {classItem.instructor || "your instructor"}</p><ClassJoinControls session={classItem} role="Student" onJoin={onJoinClass} /></div>
                  </article>
                );
              })}
            </div>
          ) : <p className="portal-empty-state">No upcoming classes are scheduled.</p>}
        </section>

        <section className="student-portal-card translation-settings-card">
          <div className="portal-section-heading">
            <div><span className="section-number">04</span><h2>Translation Settings</h2></div>
            <p>Choose the language used for translated captions.</p>
          </div>
          <div className="current-language"><span>Current language</span><strong>{savedLanguage}</strong></div>
          <label className="language-select-label" htmlFor="student-language">Preferred language</label>
          <div className="language-save-row">
            <select id="student-language" value={selectedLanguage} onChange={(event) => { setSelectedLanguage(event.target.value); setSaveMessage(""); }}>
              {languageOptions.map((language) => <option key={language}>{language}</option>)}
            </select>
            <button onClick={saveLanguage}>Save Preference</button>
          </div>
          {saveMessage && <p className="language-save-message" role="status">{saveMessage}</p>}
        </section>

        <section className="student-portal-card caption-preview-card">
          <div className="portal-section-heading">
            <div><span className="section-number">05</span><h2>Live Caption Preview</h2></div>
            <p>Preview captions in your saved language.</p>
          </div>
          <div className="caption-preview-screen">
            <div className="caption-preview-top"><span className="live-dot" /> Live caption preview</div>
            <div className="caption-preview-line"><span>English</span><strong>{CAPTION_SAMPLE}</strong></div>
            <div className="caption-preview-line"><span>{savedLanguage}</span><strong>{isTranslating ? "Translating preview..." : translatedPreview || "Translation unavailable"}</strong></div>
          </div>
          {previewError && <p className="translation-preview-fallback" role="status">{previewError}</p>}
        </section>

        <section className="student-portal-card certificates-card">
          <div className="portal-section-heading">
            <div><span className="section-number">06</span><h2>Certificates</h2></div>
            <p>Certificates uploaded for your student record.</p>
          </div>
          {completedAssignments.length ? (
            <div className="certificate-list">
              {completedAssignments.map((assignment) => {
                const certificate = studentCertificates.find(
                  (item) =>
                    String(item.assignmentId) === String(assignment.id) ||
                    String(item.classId) === String(assignment.classId)
                );
                return (
                  <article className="certificate-row" key={assignment.id}>
                    <div className="certificate-icon">{certificate ? "PDF" : "…"}</div>
                    <div>
                      <strong>{assignment.course || assignment.className}</strong>
                      <span>Completion Date: {formatDate(assignment.completionDate)}</span>
                    </div>
                    <span className={`student-status ${certificate ? "available" : "progress"}`}>
                      {certificate ? "Available" : "Certificate pending"}
                    </span>
                    {certificate ? (
                      <a className="certificate-download-link" href={certificate.fileData} download={certificate.fileName} target="_blank" rel="noreferrer">Download Certificate</a>
                    ) : <p>Certificate pending</p>}
                  </article>
                );
              })}
            </div>
          ) : <p className="portal-empty-state">No completed courses yet.</p>}
        </section>

        <section className="student-portal-card notifications-card">
          <div className="portal-section-heading">
            <div><span className="section-number">07</span><h2>Notifications</h2></div>
            <p>Activity generated from your current student and class records.</p>
          </div>
          <div className="notification-list">
            {notifications.map((notification) => (
              <article key={notification.id}><span className="notification-mark" /><div><strong>{notification.type}</strong><p>{notification.detail}</p></div><time>{notification.date}</time></article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default StudentPortalPage;
