import { useState } from "react";
import { courseOptions, languageOptions } from "../data/demoData";

function StudentsPage({
  students,
  canManageRecords = true,
  onCreateStudent,
  onDeleteStudent,
}) {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    language: "English",
    course: "Defensive Driving",
  });

  const generateStudent = async () => {
    if (!form.firstName || !form.lastName) return;

    const username =
      form.firstName.charAt(0).toLowerCase() +
      form.lastName.toLowerCase() +
      Math.floor(Math.random() * 1000);

    const password =
      "GLD" + Math.floor(100000 + Math.random() * 900000);

    const newStudent = {
      id: Date.now(),
      ...form,
      username,
      password,
      status: "Active",
    };

    const savedStudent = await onCreateStudent(newStudent);
    if (!savedStudent) return;

    setForm({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      language: "English",
      course: "Defensive Driving",
    });
  };

  const deleteStudent = (id) => {
    onDeleteStudent(id);
  };

  return (
    <div>
      <h1>Student Management</h1>

      {canManageRecords && (
      <div className="student-form">
        <input
          placeholder="First Name"
          value={form.firstName}
          onChange={(e) =>
            setForm({ ...form, firstName: e.target.value })
          }
        />

        <input
          placeholder="Last Name"
          value={form.lastName}
          onChange={(e) =>
            setForm({ ...form, lastName: e.target.value })
          }
        />

        <input
          placeholder="Email"
          value={form.email}
          onChange={(e) =>
            setForm({ ...form, email: e.target.value })
          }
        />

        <input
          placeholder="Phone"
          value={form.phone}
          onChange={(e) =>
            setForm({ ...form, phone: e.target.value })
          }
        />

        <select
          value={form.language}
          onChange={(e) =>
            setForm({ ...form, language: e.target.value })
          }
        >
          {languageOptions.map((language) => (
            <option key={language}>{language}</option>
          ))}
        </select>

        <select
          value={form.course}
          onChange={(e) =>
            setForm({ ...form, course: e.target.value })
          }
        >
          {courseOptions.map((course) => (
            <option key={course}>{course}</option>
          ))}
        </select>

        <button onClick={generateStudent}>
          Generate Student Account
        </button>
      </div>
      )}

      <div className="content-card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Password</th>
              <th>Language</th>
              <th>Course</th>
              <th>Status</th>
              {canManageRecords && <th>Action</th>}
            </tr>
          </thead>

          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={canManageRecords ? "7" : "6"} className="empty-table-cell">
                  No students created yet.
                </td>
              </tr>
            ) : (
              students.map((student) => (
                <tr key={student.id}>
                  <td>
                    {student.firstName} {student.lastName}
                  </td>
                  <td>{student.username}</td>
                  <td>{student.password}</td>
                  <td>{student.language}</td>
                  <td>{student.course}</td>
                  <td>{student.status}</td>
                  {canManageRecords && (
                  <td>
                    <button
                      onClick={() => deleteStudent(student.id)}
                    >
                      Delete
                    </button>
                  </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default StudentsPage;
