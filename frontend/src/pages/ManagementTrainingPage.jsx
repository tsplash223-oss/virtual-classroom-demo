import { useState } from "react";
import { joinManagementSession } from "../services/managementService";
import { getJoinAvailability } from "../services/videoProviderService";

const meetingTypes = [
  "Staff Meeting",
  "Management Training",
  "Instructor Training",
  "Operations Discussion",
];

function ManagementTrainingPage({
  sessions,
  canManageRecords = true,
  onCreateSession,
  onDeleteSession,
  currentRole,
}) {
  const [form, setForm] = useState({
    title: "",
    meetingType: "Staff Meeting",
    hostName: "",
    date: "",
    time: "",
    notes: "",
  });

  const createSession = async () => {
    if (!form.title || !form.hostName || !form.date || !form.time) return;

    const newSession = {
      id: Date.now(),
      ...form,
      status: "Scheduled",
      createdAt: new Date().toISOString(),
    };

    await onCreateSession(newSession);

    setForm({
      title: "",
      meetingType: "Staff Meeting",
      hostName: "",
      date: "",
      time: "",
      notes: "",
    });
  };

  const deleteSession = (id) => {
    onDeleteSession(id);
  };

  return (
    <div>
      <h1>Management Training</h1>
      <p className="small-text">
        Internal meeting and training area for Green Light Drivers staff and management.
      </p>

      {canManageRecords && (
      <div className="student-form">
        <input
          placeholder="Session Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />

        <select
          value={form.meetingType}
          onChange={(e) => setForm({ ...form, meetingType: e.target.value })}
        >
          {meetingTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>

        <input
          placeholder="Host Name"
          value={form.hostName}
          onChange={(e) => setForm({ ...form, hostName: e.target.value })}
        />

        <input
          type="date"
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
        />

        <input
          type="time"
          value={form.time}
          onChange={(e) => setForm({ ...form, time: e.target.value })}
        />

        <textarea
          placeholder="Notes"
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />

        <button onClick={createSession}>Create Session</button>
      </div>
      )}

      <div className="content-card">
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Type</th>
              <th>Host</th>
              <th>Date</th>
              <th>Time</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {sessions.length === 0 ? (
              <tr>
                <td colSpan="7" className="empty-table-cell">No management sessions scheduled.</td>
              </tr>
            ) : sessions.map((session) => {
              const availability = getJoinAvailability(session);
              return (
              <tr key={session.id}>
                <td>{session.title}</td>
                <td>{session.meetingType}</td>
                <td>{session.hostName}</td>
                <td>{session.date}</td>
                <td>{session.time}</td>
                <td>
                  <span className="status-pill">{session.status}</span>
                </td>
                <td>
                  {availability.isOpen ? (
                    <button type="button" onClick={() => joinManagementSession(session, { role: currentRole })}>Join Meeting</button>
                  ) : (
                    <>
                      <p className="small-text">{availability.message}</p>
                      {(currentRole === "Admin" || currentRole === "Instructor") && (
                        <button type="button" onClick={() => joinManagementSession(session, { openEarly: true, role: currentRole })}>Open Early</button>
                      )}
                    </>
                  )}
                  {canManageRecords && (
                    <button type="button" className="secondary-action" onClick={() => deleteSession(session.id)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ManagementTrainingPage;
