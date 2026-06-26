import { getJoinAvailability } from "../services/videoProviderService";

function ClassJoinControls({ session, role, onJoin, management = false, disabled = false }) {
  const label = management
    ? "Join Meeting"
    : role === "Student"
      ? "Join Class"
      : session.status === "Live"
        ? "Enter Class"
        : "Start Class";

  if (disabled) {
    return <button type="button" disabled>{label}</button>;
  }

  const availability = getJoinAvailability(
    session,
    new Date(),
    !management && (role === "Admin" || role === "Instructor")
  );

  if (availability.isOpen) {
    return <button type="button" className="join-class-button" onClick={() => onJoin?.(session)}>{label}</button>;
  }

  return (
    <div className="class-join-controls">
      <button type="button" disabled>{label}</button>
      <p className="small-text">{availability.message}</p>
    </div>
  );
}

export default ClassJoinControls;
