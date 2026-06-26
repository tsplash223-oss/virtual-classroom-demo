import { attendanceCheckInTime, attendanceStatus } from "../services/attendanceService";

function formatCheckInTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
}

function AttendancePage({
  assignments,
  attendance,
  onUpdateAttendance,
  onUpdateAssignmentStatus,
  canManageCompletion = false,
}) {
  const records = assignments.map((assignment) => ({
    id: assignment.id,
    student: assignment.studentName,
    className: assignment.className,
    joinTime: formatCheckInTime(attendanceCheckInTime(attendance[assignment.id])),
    leaveTime: "-",
    status: attendanceStatus(attendance[assignment.id]),
    studentId: assignment.studentId,
    classId: assignment.classId,
    checkInTime: attendanceCheckInTime(attendance[assignment.id]),
    completionStatus: assignment.completionStatus || assignment.status || "Not Started",
    completionDate: assignment.completionDate || null,
    classStatus: assignment.classItem?.status || "Scheduled",
  }));

  const markStatus = (record, status) => {
    onUpdateAttendance((currentAttendance) => ({
      ...currentAttendance,
      [record.id]: {
        assignmentId: record.id,
        studentId: record.studentId,
        classId: record.classId,
        checkInTime: record.checkInTime,
        attendanceStatus: status,
      },
    }));
  };

  const markPresent = (record) => {
    markStatus(record, "Present");
    if (record.completionStatus === "Not Started") {
      onUpdateAssignmentStatus?.(record.id, "In Progress");
    }
  };

  const markCompleted = (id) => {
    onUpdateAssignmentStatus?.(id, "Completed");
  };

  return (
    <div>
      <h1>Attendance Tracking</h1>
      <p className="small-text">
        Track student participation for Green Light Drivers online classes.
      </p>

      <div className="content-card">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Class</th>
              <th>Join Time</th>
              <th>Leave Time</th>
              <th>Status</th>
              <th>Course Progress</th>
              <th>Completion Date</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {records.length === 0 ? (
              <tr>
                <td colSpan="8" className="empty-table-cell">
                  No assigned students to track yet.
                </td>
              </tr>
            ) : (
              records.map((record) => (
                <tr key={record.id}>
                  <td>{record.student}</td>
                  <td>{record.className}</td>
                  <td>{record.joinTime}</td>
                  <td>{record.leaveTime}</td>
                  <td>
                    <span className="status-pill">{record.status}</span>
                  </td>
                  <td>
                    <span className="status-pill">{record.completionStatus}</span>
                  </td>
                  <td>{record.completionDate || "—"}</td>
                  <td>
                    <button disabled={["Ended", "Completed"].includes(record.classStatus)} onClick={() => markPresent(record)}>
                      Present
                    </button>{" "}
                    <button disabled={["Ended", "Completed"].includes(record.classStatus)} onClick={() => markStatus(record, "Absent")}>
                      Mark Absent
                    </button>{" "}
                    <button disabled={["Ended", "Completed"].includes(record.classStatus)} onClick={() => markStatus(record, "Excused")}>
                      Excuse
                    </button>
                    {canManageCompletion && (
                      <button
                        className="mark-completed-button"
                        onClick={() => markCompleted(record.id)}
                        disabled={record.completionStatus === "Completed"}
                      >
                        {record.completionStatus === "Completed"
                          ? "Completed"
                          : "Mark Completed"}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AttendancePage;
