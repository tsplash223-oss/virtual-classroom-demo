import { isDatabaseConnected, query } from "./db.js";
import { createConfiguredMeetingLink } from "./jaasConfig.js";
import { generateClassRoomName } from "./classRoomIdentity.js";

const STUDENT_COLUMNS = `
  id,
  first_name AS "firstName",
  last_name AS "lastName",
  email,
  phone,
  language,
  course,
  username,
  password,
  status,
  created_at AS "createdAt"
`;

const CLASS_COLUMNS = `
  id,
  class_name AS "className",
  course_type AS "courseType",
  instructor,
  meeting_link AS "meetingLink",
  video_provider AS "videoProvider",
  room_name AS "roomName",
  join_mode AS "joinMode",
  join_open_time AS "joinOpenTime",
  start_time AS "startTime",
  end_time AS "endTime",
  TO_CHAR(start_time, 'YYYY-MM-DD') AS date,
  TO_CHAR(start_time, 'HH24:MI') AS time,
  language,
  status,
  series_id AS "seriesId",
  series_name AS "seriesName",
  CASE WHEN recurrence_days IS NULL OR recurrence_days = ''
    THEN ARRAY[]::TEXT[] ELSE string_to_array(recurrence_days, ',') END AS "recurrenceDays",
  TO_CHAR(series_start_date, 'YYYY-MM-DD') AS "seriesStartDate",
  TO_CHAR(series_end_date, 'YYYY-MM-DD') AS "seriesEndDate",
  TO_CHAR(series_start_time, 'HH24:MI') AS "seriesStartTime",
  TO_CHAR(series_end_time, 'HH24:MI') AS "seriesEndTime",
  session_number AS "sessionNumber",
  session_count AS "sessionCount"
`;

const ASSIGNMENT_SELECT = `
  SELECT
    assignment.id,
    assignment.student_id AS "studentId",
    assignment.class_id AS "classId",
    CONCAT(student.first_name, ' ', student.last_name) AS "studentName",
    class.class_name AS "className",
    class.course_type AS course,
    assignment.status,
    TO_CHAR(assignment.completion_date, 'YYYY-MM-DD') AS "completionDate"
  FROM student_assignments assignment
  JOIN students student ON student.id = assignment.student_id
  JOIN classes class ON class.id = assignment.class_id
`;

const ATTENDANCE_COLUMNS = `
  assignment_id AS "assignmentId",
  student_id AS "studentId",
  class_id AS "classId",
  check_in_time AS "checkInTime",
  attendance_status AS "attendanceStatus"
`;

function parseRecordId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function buildUpdate(fields, body) {
  const entries = Object.entries(fields).filter(([apiField]) =>
    Object.prototype.hasOwnProperty.call(body, apiField)
  );

  return {
    values: entries.map(([apiField]) => body[apiField]),
    setClause: entries
      .map(([, databaseField], index) => `${databaseField} = $${index + 1}`)
      .join(", "),
  };
}

function getStartTime(body = {}) {
  if (body.startTime) return body.startTime;
  if (body.date && body.time) return `${body.date}T${body.time}:00`;
  return null;
}

const CLASS_STATUS_TRANSITIONS = {
  Scheduled: new Set(["Live"]),
  Live: new Set(["Ended"]),
  Ended: new Set(["Completed"]),
  Completed: new Set(),
};

function isValidClassStatus(value) {
  return Object.hasOwn(CLASS_STATUS_TRANSITIONS, value);
}

function sendLocalMode(res) {
  return res.json({
    mode: "local",
    databaseConnected: false,
  });
}

async function ensureAttendanceIsOpen(classId) {
  const result = await query("SELECT status FROM classes WHERE id = $1", [classId]);
  const status = result.rows[0]?.status;
  if (!status) {
    const error = new Error("Class not found.");
    error.status = 404;
    throw error;
  }
  if (status === "Ended" || status === "Completed") {
    const error = new Error("Attendance is locked because this class has ended.");
    error.status = 409;
    throw error;
  }
}

async function repairClassMeetingRoom(classData) {
  if (!classData?.id) return classData;

  const roomName = String(classData.roomName || "").trim() || generateClassRoomName(classData);
  const meetingLink = createConfiguredMeetingLink(roomName);
  const needsRepair =
    roomName !== classData.roomName ||
    meetingLink !== String(classData.meetingLink || "").trim() ||
    classData.videoProvider !== "jitsi" ||
    classData.joinMode !== "embedded";

  if (needsRepair) {
    await query(
      `UPDATE classes
       SET room_name = $1,
           meeting_link = NULLIF($2, ''),
           video_provider = 'jitsi',
           join_mode = 'embedded'
       WHERE id = $3`,
      [roomName, meetingLink, classData.id]
    );
  }

  return {
    ...classData,
    roomName,
    meetingLink,
    videoProvider: "jitsi",
    joinMode: "embedded",
  };
}

export function registerDataRoutes(app) {
  app.get("/students", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const result = await query(
      `SELECT ${STUDENT_COLUMNS} FROM students ORDER BY created_at DESC, id DESC`
    );
    res.json(result.rows);
  });

  app.post("/students", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const {
      firstName,
      lastName,
      email = null,
      phone = null,
      language = "English",
      course = "Defensive Driving",
      username,
      password,
      status = "Active",
    } = req.body ?? {};

    if (!firstName || !lastName || !username || !password) {
      return res.status(400).json({
        error: "firstName, lastName, username, and password are required.",
      });
    }

    const result = await query(
      `
        INSERT INTO students (
          first_name, last_name, email, phone, language, course,
          username, password, status
        )
        VALUES ($1, $2, NULLIF($3, ''), NULLIF($4, ''), $5, $6, $7, $8, $9)
        RETURNING ${STUDENT_COLUMNS}
      `,
      [
        firstName.trim(),
        lastName.trim(),
        email,
        phone,
        language,
        course,
        username.trim(),
        password,
        status,
      ]
    );

    return res.status(201).json(result.rows[0]);
  });

  app.put("/students/:id", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const id = parseRecordId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid student id." });

    const { setClause, values } = buildUpdate(
      {
        firstName: "first_name",
        lastName: "last_name",
        email: "email",
        phone: "phone",
        language: "language",
        course: "course",
        username: "username",
        password: "password",
        status: "status",
      },
      req.body ?? {}
    );

    if (!setClause) {
      return res.status(400).json({ error: "No student fields were provided." });
    }

    const result = await query(
      `UPDATE students SET ${setClause} WHERE id = $${values.length + 1} RETURNING ${STUDENT_COLUMNS}`,
      [...values, id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: "Student not found." });
    }

    return res.json(result.rows[0]);
  });

  app.delete("/students/:id", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const id = parseRecordId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid student id." });

    const result = await query("DELETE FROM students WHERE id = $1 RETURNING id", [id]);
    if (!result.rows[0]) return res.status(404).json({ error: "Student not found." });

    return res.json({ id: result.rows[0].id });
  });

  app.get("/classes", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const result = await query(
      `SELECT ${CLASS_COLUMNS} FROM classes ORDER BY start_time ASC, id ASC`
    );
    const repairedClasses = await Promise.all(result.rows.map(repairClassMeetingRoom));
    res.json(repairedClasses);
  });

  app.post("/classes", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const {
      className,
      courseType = "Defensive Driving",
      instructor,
      roomName,
      joinOpenTime,
      language = "English",
      status = "Scheduled",
      seriesId = null,
      seriesName = null,
      recurrenceDays = [],
      seriesStartDate = null,
      seriesEndDate = null,
      seriesStartTime = null,
      seriesEndTime = null,
      sessionNumber = null,
      sessionCount = null,
    } = req.body ?? {};
    const startTime = getStartTime(req.body);
    const endTime = req.body?.endTime || null;

    if (!className || !instructor || !startTime) {
      return res.status(400).json({
        error: "className, instructor, and startTime are required.",
      });
    }
    if (!isValidClassStatus(status) || status !== "Scheduled") {
      return res.status(400).json({ error: "New classes must have Scheduled status." });
    }

    const persistedRoomName = String(roomName || "").trim() || generateClassRoomName({ ...req.body, startTime });
    const persistedJoinOpenTime = joinOpenTime || new Date(new Date(startTime).getTime() - 30 * 60 * 1000).toISOString();
    const persistedMeetingLink = createConfiguredMeetingLink(persistedRoomName);

    const result = await query(
      `
        INSERT INTO classes (
          class_name, course_type, instructor, meeting_link,
          start_time, end_time, language, status, video_provider, room_name, join_mode, join_open_time,
          series_id, series_name, recurrence_days, series_start_date, series_end_date,
          series_start_time, series_end_time, session_number, session_count
        )
        VALUES ($1, $2, $3, NULLIF($4, ''), $5, $6, $7, $8, 'jitsi', $9, 'embedded', $10,
                NULLIF($11, ''), NULLIF($12, ''), NULLIF($13, ''), $14, $15, $16, $17, $18, $19)
        RETURNING ${CLASS_COLUMNS}
      `,
      [
        className.trim(),
        courseType,
        instructor.trim(),
        persistedMeetingLink,
        startTime,
        endTime,
        language,
        status,
        persistedRoomName,
        persistedJoinOpenTime,
        String(seriesId || "").trim(),
        String(seriesName || "").trim(),
        Array.isArray(recurrenceDays) ? recurrenceDays.join(",") : String(recurrenceDays || ""),
        seriesStartDate || null,
        seriesEndDate || null,
        seriesStartTime || null,
        seriesEndTime || null,
        sessionNumber || null,
        sessionCount || null,
      ]
    );

    return res.status(201).json(result.rows[0]);
  });

  app.put("/classes/:id", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const id = parseRecordId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid class id." });

    const updateBody = { ...(req.body ?? {}) };
    const startTime = getStartTime(req.body);
    if (startTime) updateBody.startTime = startTime;

    if (Object.hasOwn(updateBody, "status")) {
      const nextStatus = String(updateBody.status || "").trim();
      if (!isValidClassStatus(nextStatus)) {
        return res.status(400).json({ error: "Class status must be Scheduled, Live, Ended, or Completed." });
      }
      const currentResult = await query("SELECT status FROM classes WHERE id = $1", [id]);
      const currentStatus = currentResult.rows[0]?.status;
      if (!currentStatus) return res.status(404).json({ error: "Class not found." });
      if (nextStatus !== currentStatus && !CLASS_STATUS_TRANSITIONS[currentStatus]?.has(nextStatus)) {
        return res.status(409).json({
          error: `Class status cannot change from ${currentStatus} to ${nextStatus}.`,
        });
      }
      if (nextStatus === "Live") {
        const classResult = await query(`SELECT ${CLASS_COLUMNS} FROM classes WHERE id = $1`, [id]);
        await repairClassMeetingRoom(classResult.rows[0]);
      }
      updateBody.status = nextStatus;
    }

    const { setClause, values } = buildUpdate(
      {
        className: "class_name",
        courseType: "course_type",
        instructor: "instructor",
        // roomName and meetingLink are immutable after class creation.
        joinOpenTime: "join_open_time",
        startTime: "start_time",
        endTime: "end_time",
        language: "language",
        status: "status",
      },
      updateBody
    );

    if (!setClause) {
      return res.status(400).json({ error: "No class fields were provided." });
    }

    const result = await query(
      `UPDATE classes SET ${setClause} WHERE id = $${values.length + 1} RETURNING ${CLASS_COLUMNS}`,
      [...values, id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: "Class not found." });
    }

    return res.json(result.rows[0]);
  });

  app.delete("/classes/:id", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const id = parseRecordId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid class id." });

    const result = await query("DELETE FROM classes WHERE id = $1 RETURNING id", [id]);
    if (!result.rows[0]) return res.status(404).json({ error: "Class not found." });

    return res.json({ id: result.rows[0].id });
  });

  app.get("/assignments", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const result = await query(`${ASSIGNMENT_SELECT} ORDER BY assignment.id DESC`);
    res.json(result.rows);
  });

  app.post("/assignments", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const studentId = parseRecordId(req.body?.studentId);
    const classId = parseRecordId(req.body?.classId);

    if (!studentId || !classId) {
      return res.status(400).json({ error: "studentId and classId are required." });
    }

    const insertResult = await query(
      `
        INSERT INTO student_assignments (student_id, class_id)
        VALUES ($1, $2)
        RETURNING id
      `,
      [studentId, classId]
    );
    const result = await query(
      `${ASSIGNMENT_SELECT} WHERE assignment.id = $1`,
      [insertResult.rows[0].id]
    );

    return res.status(201).json(result.rows[0]);
  });

  app.put("/assignments/:id", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const id = parseRecordId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid assignment id." });

    const { setClause, values } = buildUpdate(
      { status: "status", completionDate: "completion_date" },
      req.body ?? {}
    );
    if (!setClause) {
      return res.status(400).json({ error: "No assignment fields were provided." });
    }

    const updateResult = await query(
      `UPDATE student_assignments SET ${setClause} WHERE id = $${values.length + 1} RETURNING id`,
      [...values, id]
    );
    if (!updateResult.rows[0]) {
      return res.status(404).json({ error: "Assignment not found." });
    }

    const result = await query(`${ASSIGNMENT_SELECT} WHERE assignment.id = $1`, [id]);
    return res.json(result.rows[0]);
  });

  app.delete("/assignments/:id", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);

    const id = parseRecordId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid assignment id." });

    const result = await query(
      "DELETE FROM student_assignments WHERE id = $1 RETURNING id",
      [id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: "Assignment not found." });
    }

    return res.json({ id: result.rows[0].id });
  });

  app.get("/attendance", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);
    const result = await query(`SELECT ${ATTENDANCE_COLUMNS} FROM attendance ORDER BY updated_at DESC`);
    return res.json(result.rows);
  });

  app.post("/attendance/check-in", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);
    const assignmentId = parseRecordId(req.body?.assignmentId);
    const studentId = parseRecordId(req.body?.studentId);
    const classId = parseRecordId(req.body?.classId);
    if (!assignmentId || !studentId || !classId) {
      return res.status(400).json({ error: "assignmentId, studentId, and classId are required." });
    }

    const assignment = await query(
      "SELECT id FROM student_assignments WHERE id = $1 AND student_id = $2 AND class_id = $3",
      [assignmentId, studentId, classId]
    );
    if (!assignment.rows[0]) {
      return res.status(400).json({ error: "The student is not assigned to this class." });
    }
    await ensureAttendanceIsOpen(classId);

    await query(
      `INSERT INTO attendance (assignment_id, student_id, class_id, check_in_time, attendance_status)
       VALUES ($1, $2, $3, NOW(), 'Present')
       ON CONFLICT (assignment_id) DO UPDATE SET
         check_in_time = COALESCE(attendance.check_in_time, NOW()),
         attendance_status = 'Present',
         updated_at = NOW()`,
      [assignmentId, studentId, classId]
    );
    const result = await query(
      `SELECT ${ATTENDANCE_COLUMNS} FROM attendance WHERE assignment_id = $1`,
      [assignmentId]
    );
    return res.status(200).json(result.rows[0]);
  });

  app.put("/attendance/:assignmentId", async (req, res) => {
    if (!isDatabaseConnected()) return sendLocalMode(res);
    const assignmentId = parseRecordId(req.params.assignmentId);
    const studentId = parseRecordId(req.body?.studentId);
    const classId = parseRecordId(req.body?.classId);
    const attendanceStatus = String(req.body?.attendanceStatus || "").trim();
    if (!assignmentId || !studentId || !classId || !["Present", "Absent", "Excused"].includes(attendanceStatus)) {
      return res.status(400).json({ error: "Valid assignment, student, class, and attendance status are required." });
    }

    const assignment = await query(
      "SELECT id FROM student_assignments WHERE id = $1 AND student_id = $2 AND class_id = $3",
      [assignmentId, studentId, classId]
    );
    if (!assignment.rows[0]) {
      return res.status(400).json({ error: "The student is not assigned to this class." });
    }
    await ensureAttendanceIsOpen(classId);

    const result = await query(
      `INSERT INTO attendance (assignment_id, student_id, class_id, check_in_time, attendance_status)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (assignment_id) DO UPDATE SET
         attendance_status = EXCLUDED.attendance_status,
         check_in_time = COALESCE(attendance.check_in_time, EXCLUDED.check_in_time),
         updated_at = NOW()
       RETURNING ${ATTENDANCE_COLUMNS}`,
      [assignmentId, studentId, classId, req.body?.checkInTime || null, attendanceStatus]
    );
    return res.json(result.rows[0]);
  });
}
