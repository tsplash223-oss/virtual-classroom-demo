import { useMemo, useState } from "react";
import { joinManagementSession } from "../services/managementService";
import ClassJoinControls from "../components/ClassJoinControls";

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});

const fullDateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

const eventTypes = [
  "Driving Class",
  "DUI Class",
  "DUI Risk Class",
  "Joshua's Law",
  "Management Training",
  "Staff Meeting",
  "Instructor Training",
];

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfWeek(date) {
  const next = new Date(date);
  next.setDate(date.getDate() - date.getDay());
  return next;
}

function getMonthDays(date) {
  const firstDay = new Date(date.getFullYear(), date.getMonth(), 1);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const start = startOfWeek(firstDay);
  const days = [];

  for (let index = 0; index < 42; index += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    days.push({
      date: day,
      isCurrentMonth: day.getMonth() === firstDay.getMonth(),
      key: toDateKey(day),
    });

    if (day > lastDay && day.getDay() === 6) break;
  }

  return days;
}

function getWeekDays(date) {
  const start = startOfWeek(date);

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return {
      date: day,
      isCurrentMonth: true,
      key: toDateKey(day),
    };
  });
}

function normalizeClassEvent(classItem) {
  const course = classItem.courseType || "Driving Class";
  let eventType = "Driving Class";

  if (course.includes("DUI Risk")) eventType = "DUI Risk Class";
  else if (course.includes("DUI")) eventType = "DUI Class";
  else if (course.includes("Joshua")) eventType = "Joshua's Law";

  return {
    id: `class-${classItem.id}`,
    source: "class",
    sourceId: classItem.id,
    title: classItem.className || course,
    eventType,
    date: classItem.date,
    time: classItem.time,
    instructorOrHost: classItem.instructor || "Unassigned",
    classData: classItem,
    status: classItem.status || "Scheduled",
    language: classItem.language,
  };
}

function normalizeManagementEvent(session) {
  const type = eventTypes.includes(session.meetingType)
    ? session.meetingType
    : "Management Training";

  return {
    id: `management-${session.id}`,
    source: "management",
    sourceId: session.id,
    title: session.title || type,
    eventType: type,
    date: session.date,
    time: session.time,
    instructorOrHost: session.hostName || "Unassigned",
    sessionData: session,
    status: session.status || "Scheduled",
    notes: session.notes,
  };
}

function formatTime(time) {
  if (!time) return "Time TBD";
  const [hour, minute] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hour, minute || 0, 0, 0);

  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function EventCard({ event, isCompact = false, onStartMeeting, currentRole }) {
  const session = event.source === "class" ? event.classData : event.sessionData;
  const canStartClass = currentRole === "Admin" || currentRole === "Instructor";
  return (
    <article className={isCompact ? "schedule-event compact" : "schedule-event"}>
      <div className="schedule-event-header">
        <div>
          <strong>{event.title}</strong>
          <span>{event.eventType}</span>
        </div>
        <span className="status-pill">{event.status}</span>
      </div>

      <div className="schedule-event-meta">
        <span>{event.date} at {formatTime(event.time)}</span>
        <span>{event.source === "management" ? "Host" : "Instructor"}: {event.instructorOrHost}</span>
      </div>

      <div className="schedule-actions">
        {(event.source === "management" || canStartClass) && (
          <ClassJoinControls
            session={session}
            role={currentRole}
            management={event.source === "management"}
            onJoin={(_, options) => onStartMeeting(event, options)}
          />
        )}
      </div>
    </article>
  );
}

function SchedulePage({
  classes = [],
  managementSessions = [],
  onStartClassroom,
  currentRole,
}) {
  const [viewMode, setViewMode] = useState("week");
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const events = useMemo(
    () =>
      [...classes.map(normalizeClassEvent), ...managementSessions.map(normalizeManagementEvent)]
        .filter((event) => event.date)
        .sort((first, second) => {
          const firstTime = `${first.date}T${first.time || "00:00"}`;
          const secondTime = `${second.date}T${second.time || "00:00"}`;
          return firstTime.localeCompare(secondTime);
        }),
    [classes, managementSessions]
  );

  const visibleDays = viewMode === "month" ? getMonthDays(today) : getWeekDays(today);
  const todayEvents = events.filter((event) => event.date === todayKey);
  const upcomingEvents = events.filter((event) => event.date >= todayKey);
  const managementEvents = events.filter((event) => event.source === "management");

  const handleStartMeeting = (event, options) => {
    if (event.source === "class") {
      onStartClassroom?.(event.classData, options);
      return;
    }

    joinManagementSession(event.sessionData, { ...options, role: currentRole });
  };

  return (
    <div>
      <div className="topbar schedule-topbar">
        <div>
          <h1>Calendar & Schedule</h1>
          <p>Today is {fullDateFormatter.format(today)}.</p>
        </div>

        <div className="schedule-view-buttons">
          <button type="button" onClick={() => setViewMode("today")}>
            Today
          </button>
          <button type="button" onClick={() => setViewMode("week")}>
            This Week
          </button>
          <button type="button" onClick={() => setViewMode("month")}>
            This Month
          </button>
        </div>
      </div>

      <div className="stat-grid schedule-summary-grid">
        <div className="stat-card">
          <h3>Today's Classes</h3>
          <strong>{todayEvents.filter((event) => event.source === "class").length}</strong>
        </div>
        <div className="stat-card">
          <h3>Upcoming Classes</h3>
          <strong>{upcomingEvents.filter((event) => event.source === "class").length}</strong>
        </div>
        <div className="stat-card">
          <h3>Management Sessions</h3>
          <strong>{managementEvents.length}</strong>
        </div>
        <div className="stat-card">
          <h3>Total Scheduled Events</h3>
          <strong>{events.length}</strong>
        </div>
      </div>

      <div className="schedule-layout">
        <section className="content-card schedule-calendar">
          <div className="section-heading schedule-section-heading">
            <div>
              <h2>
                {viewMode === "today"
                  ? "Today's Calendar"
                  : viewMode === "month"
                    ? "Monthly Calendar"
                    : "Weekly Calendar"}
              </h2>
              <p>Classes and internal sessions by date.</p>
            </div>
          </div>

          <div className={viewMode === "month" ? "calendar-grid month" : "calendar-grid"}>
            {visibleDays
              .filter((day) => viewMode !== "today" || day.key === todayKey)
              .map((day) => {
                const dayEvents = events.filter((event) => event.date === day.key);

                return (
                  <div
                    className={`calendar-day ${day.key === todayKey ? "is-today" : ""} ${
                      day.isCurrentMonth ? "" : "muted"
                    }`}
                    key={day.key}
                  >
                    <div className="calendar-day-header">
                      <span>{dayFormatter.format(day.date)}</span>
                      <strong>{day.date.getDate()}</strong>
                    </div>

                    {dayEvents.length === 0 ? (
                      <p className="calendar-empty">No scheduled events for this date.</p>
                    ) : (
                      <div className="calendar-event-list">
                        {dayEvents.map((event) => (
                          <EventCard
                            key={event.id}
                            event={event}
                            isCompact={viewMode === "month"}
                            onStartMeeting={handleStartMeeting}
                            currentRole={currentRole}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </section>

        <aside className="content-card upcoming-panel">
          <h2>Upcoming Schedule</h2>

          {upcomingEvents.length === 0 ? (
            <p className="empty-state">No upcoming scheduled events.</p>
          ) : (
            upcomingEvents.slice(0, 8).map((event) => (
              <div className="upcoming-item" key={event.id}>
                <strong>{event.title}</strong>
                <span>{event.eventType}</span>
                <div className="upcoming-item-meta">
                  <p>{event.date} at {formatTime(event.time)}</p>
                  <p>{event.source === "management" ? "Host" : "Instructor"}: {event.instructorOrHost}</p>
                </div>
                <span className="status-pill">{event.status}</span>
                {(event.source === "management" || currentRole === "Admin" || currentRole === "Instructor") && (
                  <ClassJoinControls
                    session={event.source === "class" ? event.classData : event.sessionData}
                    role={currentRole}
                    management={event.source === "management"}
                    onJoin={(_, options) => handleStartMeeting(event, options)}
                  />
                )}
              </div>
            ))
          )}
        </aside>
      </div>
    </div>
  );
}

export default SchedulePage;
