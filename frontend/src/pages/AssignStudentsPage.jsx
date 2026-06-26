import { useMemo, useState } from "react";
import { courseOptions } from "../data/demoData";
import { sessionsForAssignmentTarget } from "../services/recurrenceService";

function AssignStudentsPage({ students, classes, assignments, canDeleteRecords = true, onCreateAssignment, onDeleteAssignment }) {
  const [form, setForm] = useState({ studentId: "", targetKey: "", course: "Defensive Driving" });
  const [message, setMessage] = useState("");
  const [isAssigning, setIsAssigning] = useState(false);

  const seriesGroups = useMemo(() => {
    const groups = new Map();
    classes.filter((item) => item.seriesId).forEach((session) => {
      if (!groups.has(session.seriesId)) groups.set(session.seriesId, []);
      groups.get(session.seriesId).push(session);
    });
    return [...groups.entries()].map(([seriesId, sessions]) => ({ seriesId, sessions }));
  }, [classes]);
  const oneTimeClasses = classes.filter((item) => !item.seriesId);

  const selectedSessions = (targetKey = form.targetKey) => {
    return sessionsForAssignmentTarget(classes, targetKey);
  };

  const updateTarget = (targetKey) => {
    const selectedClass = selectedSessions(targetKey)[0];
    setForm((current) => ({ ...current, targetKey, course: selectedClass?.courseType || current.course }));
    setMessage("");
  };

  const assignStudent = async () => {
    if (!form.studentId || !form.targetKey) return;
    const student = students.find((item) => String(item.id) === String(form.studentId));
    const sessions = selectedSessions();
    if (!student || !sessions.length) return;

    const unassignedSessions = sessions.filter((classItem) => !assignments.some(
      (assignment) => String(assignment.studentId) === String(student.id) && String(assignment.classId) === String(classItem.id)
    ));
    if (!unassignedSessions.length) {
      setMessage("This student is already assigned to every selected session.");
      return;
    }

    setIsAssigning(true);
    let assignedCount = 0;
    try {
      for (let index = 0; index < unassignedSessions.length; index += 1) {
        const classItem = unassignedSessions[index];
        const saved = await onCreateAssignment({
          id: Date.now() + index,
          studentId: student.id,
          classId: classItem.id,
          studentName: `${student.firstName} ${student.lastName}`,
          className: classItem.className,
          course: form.course || classItem.courseType,
          status: "Not Started",
          completionDate: null,
        });
        if (saved) assignedCount += 1;
      }
      setMessage(`Student assigned to ${assignedCount} ${assignedCount === 1 ? "session" : "sessions"}. Reminder and starting-soon emails were scheduled for each session.`);
      setForm({ studentId: "", targetKey: "", course: "Defensive Driving" });
    } finally {
      setIsAssigning(false);
    }
  };

  return <div>
    <h1>Assign Students</h1>
    <div className="student-form">
      <select value={form.studentId} onChange={(event) => setForm({ ...form, studentId: event.target.value })}>
        <option value="">Select Student</option>{students.map((student) => <option key={student.id} value={student.id}>{student.firstName} {student.lastName}</option>)}
      </select>
      <select value={form.targetKey} onChange={(event) => updateTarget(event.target.value)}>
        <option value="">Select Class or Series</option>
        {seriesGroups.length > 0 && <optgroup label="Recurring Series">{seriesGroups.map(({ seriesId, sessions }) => <option key={seriesId} value={`series:${seriesId}`}>{sessions[0].seriesName || sessions[0].className} ({sessions.length} sessions)</option>)}</optgroup>}
        {oneTimeClasses.length > 0 && <optgroup label="One-time Classes">{oneTimeClasses.map((classItem) => <option key={classItem.id} value={`class:${classItem.id}`}>{classItem.className} — {classItem.date}</option>)}</optgroup>}
      </select>
      <select value={form.course} onChange={(event) => setForm({ ...form, course: event.target.value })}>{courseOptions.map((course) => <option key={course}>{course}</option>)}</select>
      <button type="button" onClick={assignStudent} disabled={isAssigning}>{isAssigning ? "Assigning…" : "Assign Student"}</button>
    </div>
    {message && <p className="class-form-message" role="status">{message}</p>}

    <div className="content-card"><table><thead><tr><th>Student</th><th>Class</th><th>Course</th><th>Language</th><th>Status</th>{canDeleteRecords && <th>Action</th>}</tr></thead>
      <tbody>{assignments.length === 0 ? <tr><td colSpan={canDeleteRecords ? "6" : "5"} className="empty-table-cell">No students assigned yet.</td></tr> : assignments.map((assignment) => <tr key={assignment.id}>
        <td>{assignment.studentName}</td><td>{assignment.className}</td><td>{assignment.course}</td><td>{students.find((student) => String(student.id) === String(assignment.studentId))?.language || "English"}</td><td>{assignment.status}</td>
        {canDeleteRecords && <td><button type="button" onClick={() => onDeleteAssignment(assignment.id)}>Delete</button></td>}
      </tr>)}</tbody>
    </table></div>
  </div>;
}

export default AssignStudentsPage;
