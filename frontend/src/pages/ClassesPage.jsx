import { Fragment, useMemo, useState } from "react";
import { courseOptions, languageOptions } from "../data/demoData";
import ClassJoinControls from "../components/ClassJoinControls";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const EMPTY_FORM = {
  classType: "One-time",
  className: "",
  courseType: "Defensive Driving",
  instructor: "",
  date: "",
  time: "",
  startDate: "",
  endDate: "",
  recurrenceDays: [],
  startTime: "",
  endTime: "",
  language: "English",
};

function displayTime(value) {
  if (!value) return "TBD";
  const date = new Date(`2026-01-01T${value}`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function SessionTable({ sessions, canManageRecords, canStartClasses, currentRole, onDeleteClass, onStartClass }) {
  return (
    <table>
      <thead><tr><th>Class Name</th><th>Course</th><th>Instructor</th><th>Date</th><th>Time</th><th>Language</th><th>Status</th>{(canManageRecords || canStartClasses) && <th>Action</th>}</tr></thead>
      <tbody>
        {sessions.map((item) => (
          <tr key={item.id}>
            <td>{item.className}{item.seriesId && <small className="session-number">Session {item.sessionNumber} of {item.sessionCount}</small>}</td>
            <td>{item.courseType}</td><td>{item.instructor}</td><td>{item.date}</td><td>{displayTime(item.time)}</td><td>{item.language}</td><td>{item.status}</td>
            {(canManageRecords || canStartClasses) && <td>
              {canStartClasses && <ClassJoinControls session={item} role={currentRole} onJoin={onStartClass} />}
              {canManageRecords && <button type="button" onClick={() => onDeleteClass(item.id)}>Delete</button>}
            </td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ClassesPage({ classes, canManageRecords = true, canStartClasses = false, currentRole, onCreateClass, onDeleteClass, onStartClass }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [expandedSeries, setExpandedSeries] = useState(new Set());
  const [formMessage, setFormMessage] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const seriesGroups = useMemo(() => {
    const groups = new Map();
    classes.filter((item) => item.seriesId).forEach((session) => {
      if (!groups.has(session.seriesId)) groups.set(session.seriesId, []);
      groups.get(session.seriesId).push(session);
    });
    return [...groups.entries()].map(([seriesId, sessions]) => ({
      seriesId,
      sessions: sessions.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
    }));
  }, [classes]);
  const oneTimeClasses = classes.filter((item) => !item.seriesId);

  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const toggleDay = (day) => setForm((current) => ({
    ...current,
    recurrenceDays: current.recurrenceDays.includes(day)
      ? current.recurrenceDays.filter((item) => item !== day)
      : [...current.recurrenceDays, day],
  }));

  const createClass = async () => {
    setFormMessage("");
    const commonMissing = !form.className || !form.instructor;
    const recurringMissing = !form.startDate || !form.endDate || !form.startTime || !form.endTime || !form.recurrenceDays.length;
    const oneTimeMissing = !form.date || !form.time;
    if (commonMissing || (form.classType === "Recurring" ? recurringMissing : oneTimeMissing)) {
      setFormMessage("Complete all required class fields before creating the class.");
      return;
    }
    if (form.classType === "Recurring" && form.endTime <= form.startTime) {
      setFormMessage("End time must be after start time.");
      return;
    }

    setIsCreating(true);
    try {
      const result = await onCreateClass({
        id: Date.now(),
        ...form,
        seriesName: form.className,
        status: "Scheduled",
        students: 0,
      });
      if (!result) return;
      const count = Array.isArray(result) ? result.length : 1;
      setFormMessage(Array.isArray(result) ? `Recurring series created with ${count} sessions.` : "Class created.");
      setForm(EMPTY_FORM);
    } catch (error) {
      setFormMessage(error.message);
    } finally {
      setIsCreating(false);
    }
  };

  const toggleSeries = (seriesId) => setExpandedSeries((current) => {
    const next = new Set(current);
    if (next.has(seriesId)) next.delete(seriesId); else next.add(seriesId);
    return next;
  });

  return <div>
    <h1>Class Management</h1>
    {canManageRecords && <section className="content-card class-creation-card">
      <div className="class-type-selector">
        <label htmlFor="class-type">Class Type</label>
        <select id="class-type" value={form.classType} onChange={(event) => updateField("classType", event.target.value)}>
          <option value="One-time">One-time class</option><option value="Recurring">Recurring class</option>
        </select>
      </div>
      <div className="recurring-class-form">
        <label>Class / Series Name<input placeholder="Class Name" value={form.className} onChange={(event) => updateField("className", event.target.value)} /></label>
        <label>Course<select value={form.courseType} onChange={(event) => updateField("courseType", event.target.value)}>{courseOptions.map((course) => <option key={course}>{course}</option>)}</select></label>
        <label>Instructor<input placeholder="Instructor Name" value={form.instructor} onChange={(event) => updateField("instructor", event.target.value)} /></label>
        <label>Language<select value={form.language} onChange={(event) => updateField("language", event.target.value)}>{languageOptions.map((language) => <option key={language}>{language}</option>)}</select></label>
        {form.classType === "One-time" ? <>
          <label>Date<input type="date" value={form.date} onChange={(event) => updateField("date", event.target.value)} /></label>
          <label>Start Time<input type="time" value={form.time} onChange={(event) => updateField("time", event.target.value)} /></label>
        </> : <>
          <label>Start Date<input type="date" value={form.startDate} onChange={(event) => updateField("startDate", event.target.value)} /></label>
          <label>End Date<input type="date" value={form.endDate} onChange={(event) => updateField("endDate", event.target.value)} /></label>
          <label>Start Time<input type="time" value={form.startTime} onChange={(event) => updateField("startTime", event.target.value)} /></label>
          <label>End Time<input type="time" value={form.endTime} onChange={(event) => updateField("endTime", event.target.value)} /></label>
          <fieldset className="weekday-selector"><legend>Days of Week</legend>{WEEKDAYS.map((day) => <label key={day}><input type="checkbox" checked={form.recurrenceDays.includes(day)} onChange={() => toggleDay(day)} />{day}</label>)}</fieldset>
        </>}
      </div>
      <button type="button" onClick={createClass} disabled={isCreating}>{isCreating ? "Creating…" : form.classType === "Recurring" ? "Create Recurring Series" : "Create Class"}</button>
      {formMessage && <p className="class-form-message" role="status">{formMessage}</p>}
    </section>}

    {seriesGroups.length > 0 && <section className="content-card series-management-section">
      <h2>Recurring Class Series</h2>
      <table><thead><tr><th>Series Name</th><th>Days</th><th>Time</th><th>Date Range</th><th>Sessions</th><th>Action</th></tr></thead>
        <tbody>{seriesGroups.map(({ seriesId, sessions }) => {
          const first = sessions[0];
          const open = expandedSeries.has(seriesId);
          return <Fragment key={seriesId}>
            <tr key={seriesId}><td>{first.seriesName || first.className}</td><td>{(first.recurrenceDays || []).join(", ")}</td><td>{displayTime(first.seriesStartTime || first.time)} – {displayTime(first.seriesEndTime)}</td><td>{first.seriesStartDate} – {first.seriesEndDate}</td><td>{sessions.length}</td><td><button type="button" onClick={() => toggleSeries(seriesId)}>{open ? "Hide Sessions" : "View Sessions"}</button></td></tr>
            {open && <tr key={`${seriesId}-sessions`}><td colSpan="6" className="series-session-table"><SessionTable sessions={sessions} canManageRecords={canManageRecords} canStartClasses={canStartClasses} currentRole={currentRole} onDeleteClass={onDeleteClass} onStartClass={onStartClass} /></td></tr>}
          </Fragment>;
        })}</tbody>
      </table>
    </section>}

    <section className="content-card"><h2>One-time Classes</h2>
      {oneTimeClasses.length ? <SessionTable sessions={oneTimeClasses} canManageRecords={canManageRecords} canStartClasses={canStartClasses} currentRole={currentRole} onDeleteClass={onDeleteClass} onStartClass={onStartClass} /> : <p className="empty-state">No one-time classes created yet.</p>}
    </section>
  </div>;
}

export default ClassesPage;
