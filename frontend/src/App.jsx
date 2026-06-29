import { useEffect, useRef, useState } from "react";
import logo from "./assets/greenlight-logo.jpg";
import "./App.css";
import LiveCaptionPanel from "./components/LiveCaptionPanel";
import ClassroomVideo from "./components/ClassroomVideo";
import { CaptionHistory, CurrentCaptionOverlay } from "./components/ClassroomCaptions";
import StudentCaptionChannel from "./components/StudentCaptionChannel";
import { publishCaption } from "./services/captionService";
import StudentsPage from "./pages/StudentsPage";
import AttendancePage from "./pages/AttendancePage";
import ClassesPage from "./pages/ClassesPage";
import SchedulePage from "./pages/SchedulePage.jsx";
import AssignStudentsPage from "./pages/AssignStudentsPage.jsx";
import ManagementTrainingPage from "./pages/ManagementTrainingPage.jsx";
import EmailCenterPage from "./pages/EmailCenterPage.jsx";
import StudentPortalPage from "./pages/StudentPortalPage.jsx";
import UserAccountsPage from "./pages/UserAccountsPage.jsx";
import ClassRosterPage from "./pages/ClassRosterPage.jsx";
import ClassJoinControls from "./components/ClassJoinControls";
import {
  createStudent as createStoredStudent,
  deleteStudent as deleteStoredStudent,
  getStudents,
  updateStudent as updateStoredStudent,
} from "./services/studentService";
import {
  applySavedStudentLanguages,
  removeStudentLanguage,
  saveStudentLanguage,
} from "./services/studentPreferenceService";
import {
  deleteCertificatesForStudent,
  getCertificates,
  saveCertificate,
} from "./services/certificateService";
import {
  createClass as createStoredClass,
  createClassSeries as createStoredClassSeries,
  deleteClass as deleteStoredClass,
  getClasses,
  updateClass as updateStoredClass,
} from "./services/classService";
import {
  createAssignment as createStoredAssignment,
  deleteAssignment as deleteStoredAssignment,
  getAssignments,
  updateAssignment as updateStoredAssignment,
} from "./services/assignmentService";
import {
  attendanceStatus,
  checkIn,
  getAttendance,
  loadAttendance,
  persistAttendanceRecord,
  saveAttendance,
} from "./services/attendanceService";
import {
  canRoleViewManagementSession,
  createManagementSession,
  deleteManagementSession,
  getManagementSessions,
  joinManagementSession,
  saveManagementSessions,
} from "./services/managementService";
import {
  acknowledgeDefaultAdminCredentials,
  authenticateUser,
  createUserAccount,
  deleteUserAccount,
  generateUserId,
  getUserAccounts,
  initializeUserAccounts,
  synchronizeStudentLoginAccounts,
} from "./services/userAccountService";
import {
  clearLocalTestData,
} from "./services/localDataService";
import { getBackendHealth } from "./services/apiClient";
import {
  onStudentAssignedToClass,
  onStudentCreated,
} from "./services/emailService";
import { getJoinAvailability } from "./services/videoProviderService";

const roleNavigation = {
  Admin: [
    { screen: "dashboard", label: "Dashboard" },
    { screen: "schedule", label: "Schedule" },
    { screen: "students", label: "Students" },
    { screen: "classes", label: "Classes" },
    { screen: "assign", label: "Assign Students" },
    { screen: "classRoster", label: "Class Roster" },
    { screen: "attendance", label: "Attendance" },
    { screen: "email", label: "Email Center" },
    { screen: "management", label: "Management Training" },
    { screen: "userAccounts", label: "User Accounts" },
  ],
  Staff: [
    { screen: "dashboard", label: "Dashboard" },
    { screen: "schedule", label: "Schedule" },
    { screen: "students", label: "Students" },
    { screen: "classes", label: "Classes" },
    { screen: "assign", label: "Assign Students" },
    { screen: "classRoster", label: "Class Roster" },
    { screen: "attendance", label: "Attendance" },
    { screen: "email", label: "Email Center" },
    { screen: "management", label: "Management Training" },
  ],
  Instructor: [
    { screen: "dashboard", label: "Instructor Dashboard" },
    { screen: "schedule", label: "Schedule" },
    { screen: "classes", label: "Classes" },
    { screen: "classRoster", label: "Class Roster" },
    { screen: "attendance", label: "Attendance" },
    { screen: "management", label: "Management Training" },
  ],
  Student: [{ screen: "studentPortal", label: "Student Portal" }],
};

const DEMO_NOTE = "Demo version for portfolio showcase. No real student data.";

function DemoBadge({ compact = false }) {
  return (
    <div className={compact ? "demo-badge compact" : "demo-badge"} role="note">
      <strong>DEMO</strong>
      {!compact && <span>{DEMO_NOTE}</span>}
    </div>
  );
}

function canAccessScreen(currentRole, screen) {
  if (screen === "login") return true;
  if (screen === "classroom") {
    return currentRole === "Student" || currentRole === "Instructor" || currentRole === "Admin";
  }

  return roleNavigation[currentRole]?.some((item) => item.screen === screen);
}

function getLocalDateString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatSessionTime(time) {
  if (!time) return "Time TBD";
  const [hour, minute] = time.split(":").map(Number);
  const value = new Date();
  value.setHours(hour, minute || 0, 0, 0);
  return value.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function classIdFromPath(pathname = window.location.pathname) {
  const match = String(pathname).match(/^\/class\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : "";
}

function setBrowserClassPath(classId, { replace = false } = {}) {
  const nextPath = classId ? `/class/${encodeURIComponent(classId)}` : "/";
  window.history[replace ? "replaceState" : "pushState"]({}, "", nextPath);
}

function Sidebar({ role, screen, onNavigate }) {
  return (
    <aside className="sidebar">
      <img src={logo} alt="Green Light Drivers Logo" className="sidebar-logo-img" />

      <h2>Green Light Drivers DEMO</h2>
      <p>Virtual Classroom Demo</p>
      <DemoBadge compact />

      {roleNavigation[role].map((item) => (
        <button
          key={item.screen}
          className={screen === item.screen ? "nav-active" : ""}
          onClick={() => onNavigate(item.screen)}
        >
          {item.label}
        </button>
      ))}
    </aside>
  );
}

function RestrictedScreen() {
  return (
    <section className="content-card restricted-card">
      <h1>Access restricted. Admin permission required.</h1>
    </section>
  );
}

function GlobalNavigation({ onBack, onHome, onSignOut, homeLabel = "Dashboard" }) {
  return (
    <nav className="global-navigation" aria-label="Page navigation">
      <div>
        <button type="button" className="secondary-action" onClick={onBack}>← Back</button>
        <button type="button" className="secondary-action" onClick={onHome}>{homeLabel}</button>
      </div>
      <button type="button" className="global-sign-out" onClick={onSignOut}>Sign Out</button>
    </nav>
  );
}

function App() {
  const [screen, setScreen] = useState("login");
  const [role, setRole] = useState("");
  const [accountInitialization] = useState(() => initializeUserAccounts());
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [databaseConnected, setDatabaseConnected] = useState(null);
  const [certificates, setCertificates] = useState(() => getCertificates());
  const [currentStudentId, setCurrentStudentId] = useState(null);
  const [loginUserId, setLoginUserId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isStudentPreview, setIsStudentPreview] = useState(false);
  const [selectedRosterClassId, setSelectedRosterClassId] = useState("");
  const [activeClassroom, setActiveClassroom] = useState(null);
  const [requestedClassId, setRequestedClassId] = useState(() => classIdFromPath());
  const [sharedDataLoaded, setSharedDataLoaded] = useState(false);
  const navigationHistory = useRef([]);
  const emailScheduleSyncRef = useRef(new Set());
  const [dataError, setDataError] = useState("");
  const [attendance, setAttendance] = useState(() => getAttendance());
  const [managementSessions, setManagementSessions] = useState(() =>
    getManagementSessions()
  );
  const [userAccounts, setUserAccounts] = useState(accountInitialization.accounts);
  const [liveCaption, setLiveCaption] = useState({
    language: "Spanish",
    text: "",
  });
  const [captionHistory, setCaptionHistory] = useState([]);

  const isAdmin = role === "Admin";
  const canManageClasses = role === "Admin" || role === "Staff";
  const canStartClasses = role === "Admin" || role === "Instructor";
  const canManageManagementSessions = role === "Admin" || role === "Staff";

  useEffect(() => {
    let isCurrent = true;

    async function refreshBackendHealth() {
      try {
        const health = await getBackendHealth();
        if (isCurrent) setDatabaseConnected(health?.databaseConnected === true);
      } catch {
        if (isCurrent) setDatabaseConnected(false);
      }
    }

    refreshBackendHealth();
    const healthPoll = window.setInterval(refreshBackendHealth, 10000);

    return () => {
      isCurrent = false;
      window.clearInterval(healthPoll);
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;

    async function loadSharedData() {
      try {
        const [studentRows, classRows, assignmentRows, attendanceRows] = await Promise.all([
          getStudents(),
          getClasses(),
          getAssignments(),
          loadAttendance(),
        ]);

        if (isCurrent) {
          const loadedStudents = applySavedStudentLanguages(studentRows);
          setStudents(loadedStudents);
          setUserAccounts(synchronizeStudentLoginAccounts(loadedStudents));
          setClasses(classRows);
          setAssignments(assignmentRows);
          setAttendance(attendanceRows);
          setDataError("");
          setSharedDataLoaded(true);
        }
      } catch (error) {
        if (isCurrent) setDataError(error.message);
      }
    }

    loadSharedData();

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    assignments.forEach((assignment) => {
      const student = students.find(
        (item) => String(item.id) === String(assignment.studentId)
      );
      const classItem = classes.find(
        (item) => String(item.id) === String(assignment.classId)
      );
      if (!student?.email || classItem?.id == null) return;

      const syncKey = `${assignment.id}:${classItem.id}`;
      if (emailScheduleSyncRef.current.has(syncKey)) return;
      emailScheduleSyncRef.current.add(syncKey);

      onStudentAssignedToClass(student, classItem, assignment.id).catch((error) => {
        emailScheduleSyncRef.current.delete(syncKey);
        console.error("Unable to refresh assigned class email link", error);
      });
    });
  }, [assignments, classes, students]);

  useEffect(() => {
    if (!authenticatedUser || !requestedClassId || !sharedDataLoaded) return;
    let isCurrent = true;
    queueMicrotask(() => {
      if (!isCurrent) return;
      const requestedClass = classes.find(
        (classItem) => String(classItem.id) === String(requestedClassId)
      );
      if (!requestedClass) {
        setDataError("The requested class could not be found.");
        setRequestedClassId("");
        setBrowserClassPath("", { replace: true });
        return;
      }

      if (role === "Student") {
        const matchedStudent = students.find(
          (student) => String(student.id) === String(authenticatedUser.studentId) ||
            String(student.username || "").toLowerCase() === String(authenticatedUser.userId || "").toLowerCase()
        );
        const isAssigned = assignments.some(
          (assignment) => String(assignment.studentId) === String(matchedStudent?.id) &&
            String(assignment.classId) === String(requestedClass.id)
        );
        if (!isAssigned) {
          setDataError("This class is not assigned to your student account.");
          setRequestedClassId("");
          setBrowserClassPath("", { replace: true });
          setScreen("studentPortal");
          return;
        }
      }

      setActiveClassroom(requestedClass);
      setScreen("classroom");
    });
    return () => {
      isCurrent = false;
    };
  }, [assignments, authenticatedUser, classes, requestedClassId, role, sharedDataLoaded, students]);

  useEffect(() => {
    if (screen !== "classroom" || !activeClassroom?.id) return undefined;
    let isCurrent = true;
    const refreshClass = async () => {
      try {
        const refreshedClasses = await getClasses();
        if (!isCurrent) return;
        setClasses(refreshedClasses);
        const refreshedClass = refreshedClasses.find(
          (classItem) => String(classItem.id) === String(activeClassroom.id)
        );
        if (refreshedClass) setActiveClassroom(refreshedClass);
      } catch {
        // Keep the current classroom visible during a transient refresh failure.
      }
    };
    const pollId = window.setInterval(refreshClass, 5000);
    return () => {
      isCurrent = false;
      window.clearInterval(pollId);
    };
  }, [activeClassroom?.id, screen]);

  useEffect(() => {
    const refreshAttendance = (event) => {
      if (!event || event.key === "greenLightDrivers.attendance") {
        setAttendance(getAttendance());
      }
    };
    window.addEventListener("storage", refreshAttendance);
    const attendancePoll = window.setInterval(() => {
      loadAttendance().then(setAttendance).catch(() => {});
    }, 5000);
    return () => {
      window.removeEventListener("storage", refreshAttendance);
      window.clearInterval(attendancePoll);
    };
  }, []);

  useEffect(() => {
    const refreshCrossTabData = (event) => {
      if (!event || event.key === "greenLightDrivers.userAccounts") {
        setUserAccounts(getUserAccounts());
      }

      if (event?.key === "greenLightDrivers.students") {
        getStudents()
          .then((studentRows) => {
            const loadedStudents = applySavedStudentLanguages(studentRows);
            setStudents(loadedStudents);
            setUserAccounts(synchronizeStudentLoginAccounts(loadedStudents));
          })
          .catch(() => {});
      }
    };

    window.addEventListener("storage", refreshCrossTabData);
    return () => window.removeEventListener("storage", refreshCrossTabData);
  }, []);

  const handleCreateStudent = async (student) => {
    if (!isAdmin) return null;

    try {
      const userIdCollision = userAccounts.some((account) =>
        String(account.userId || "").toLowerCase() === String(student.username || "").toLowerCase()
      );
      const studentToSave = userIdCollision
        ? { ...student, username: generateUserId(student.firstName, student.lastName, userAccounts) }
        : student;
      const savedStudent = await createStoredStudent(studentToSave);
      setStudents((currentStudents) => [savedStudent, ...currentStudents]);
      setUserAccounts(getUserAccounts());
      try {
        await onStudentCreated(savedStudent);
        setDataError("");
      } catch (emailError) {
        setDataError(`Student created, but the account email failed: ${emailError.message}`);
      }
      return savedStudent;
    } catch (error) {
      setDataError(error.message);
      return null;
    }
  };

  const handleDeleteStudent = async (id) => {
    if (!isAdmin) return;

    try {
      await deleteStoredStudent(id);
      setStudents((currentStudents) =>
        currentStudents.filter((student) => student.id !== id)
      );
      setAssignments((currentAssignments) =>
        currentAssignments.filter((assignment) => assignment.studentId !== id)
      );
      setAttendance((currentAttendance) => saveAttendance(Object.fromEntries(
        Object.entries(currentAttendance).filter(([, record]) => String(record.studentId) !== String(id))
      )));
      removeStudentLanguage(id);
      setCertificates(deleteCertificatesForStudent(id));
      setUserAccounts(getUserAccounts());
      setDataError("");
    } catch (error) {
      setDataError(error.message);
    }
  };

  const handleCreateClass = async (classData) => {
    if (!canManageClasses) return null;

    try {
      if (classData.classType === "Recurring") {
        const savedSessions = await createStoredClassSeries(classData);
        setClasses((currentClasses) => [...currentClasses, ...savedSessions]);
        setDataError("");
        return savedSessions;
      }
      const savedClass = await createStoredClass(classData);
      setClasses((currentClasses) => [...currentClasses, savedClass]);
      setDataError("");
      return savedClass;
    } catch (error) {
      setDataError(error.message);
      return null;
    }
  };

  const handleDeleteClass = async (id) => {
    if (!canManageClasses) return;

    try {
      await deleteStoredClass(id);
      setClasses((currentClasses) =>
        currentClasses.filter((classItem) => classItem.id !== id)
      );
      setAssignments((currentAssignments) =>
        currentAssignments.filter((assignment) => assignment.classId !== id)
      );
      setAttendance((currentAttendance) => saveAttendance(Object.fromEntries(
        Object.entries(currentAttendance).filter(([, record]) => String(record.classId) !== String(id))
      )));
      setDataError("");
    } catch (error) {
      setDataError(error.message);
    }
  };

  const handleCreateAssignment = async (assignment) => {
    try {
      const savedAssignment = await createStoredAssignment(assignment);
      const assignedStudent = students.find(
        (student) => String(student.id) === String(savedAssignment.studentId)
      );
      const assignedClass = classes.find(
        (classItem) => String(classItem.id) === String(savedAssignment.classId)
      );
      if (assignedStudent && assignedClass) {
        await onStudentAssignedToClass(
          assignedStudent,
          assignedClass,
          savedAssignment.id
        );
        emailScheduleSyncRef.current.add(`${savedAssignment.id}:${assignedClass.id}`);
      }
      setAssignments((currentAssignments) => [
        savedAssignment,
        ...currentAssignments,
      ]);
      setDataError("");
      return savedAssignment;
    } catch (error) {
      setDataError(error.message);
      return null;
    }
  };

  const handleDeleteAssignment = async (id) => {
    if (!isAdmin) return;

    try {
      await deleteStoredAssignment(id);
      setAssignments((currentAssignments) =>
        currentAssignments.filter((assignment) => assignment.id !== id)
      );
      setAttendance((currentAttendance) => {
        const nextAttendance = { ...currentAttendance };
        delete nextAttendance[String(id)];
        return saveAttendance(nextAttendance);
      });
      setDataError("");
    } catch (error) {
      setDataError(error.message);
    }
  };

  const handleUpdateAssignmentStatus = async (id, status) => {
    if (status === "Completed") {
      const assignment = assignments.find((item) => String(item.id) === String(id));
      const classItem = classes.find((item) => String(item.id) === String(assignment?.classId));
      if (!["Ended", "Completed"].includes(classItem?.status)) {
        setDataError("End the class session before marking its completion.");
        return null;
      }
    }
    const updates = {
      status,
      completionDate:
        status === "Completed" ? getLocalDateString() : null,
    };

    try {
      const updatedAssignment = await updateStoredAssignment(id, updates);
      if (!updatedAssignment) return null;
      setAssignments((currentAssignments) =>
        currentAssignments.map((assignment) =>
          String(assignment.id) === String(id)
            ? { ...assignment, ...updatedAssignment }
            : assignment
        )
      );
      setDataError("");
      return updatedAssignment;
    } catch (error) {
      setDataError(error.message);
      return null;
    }
  };

  const handleUpdateAttendance = (attendanceUpdater) => {
    setAttendance((currentAttendance) => {
      const proposedAttendance =
        typeof attendanceUpdater === "function"
          ? attendanceUpdater(currentAttendance)
          : attendanceUpdater;
      const nextAttendance = Object.fromEntries(
        Object.entries(proposedAttendance).map(([assignmentId, value]) => {
          const assignment = assignments.find((item) => String(item.id) === String(assignmentId));
          const classItem = classes.find((item) => String(item.id) === String(assignment?.classId));
          if (["Ended", "Completed"].includes(classItem?.status)) {
            return [assignmentId, currentAttendance[assignmentId]];
          }
          const record = typeof value === "string"
            ? { attendanceStatus: value, checkInTime: null }
            : value;
          return [assignmentId, {
            ...record,
            assignmentId: assignment?.id ?? record?.assignmentId ?? assignmentId,
            studentId: assignment?.studentId ?? record?.studentId,
            classId: assignment?.classId ?? record?.classId,
          }];
        })
      );
      const saved = saveAttendance(nextAttendance);
      Object.entries(saved).forEach(([assignmentId, record]) => {
        if (JSON.stringify(record) !== JSON.stringify(currentAttendance[assignmentId]) && record.studentId && record.classId) {
          persistAttendanceRecord(record).catch(() => {});
        }
      });
      return saved;
    });
  };

  const handleStudentCheckIn = async (assignment) => {
    const classItem = classes.find((item) => String(item.id) === String(assignment.classId));
    if (["Ended", "Completed"].includes(classItem?.status)) {
      throw new Error("Attendance is locked because this class has ended.");
    }
    const record = await checkIn({
      assignmentId: assignment.id,
      studentId: assignment.studentId,
      classId: assignment.classId,
    });
    setAttendance((current) => saveAttendance({
      ...current,
      [String(assignment.id)]: record,
    }));
    if ((assignment.status || assignment.completionStatus) === "Not Started") {
      await handleUpdateAssignmentStatus(assignment.id, "In Progress");
    }
    return record;
  };

  const handleCreateManagementSession = async (session) => {
    if (!canManageManagementSessions) return;
    try {
      setManagementSessions(await createManagementSession(session));
      setDataError("");
    } catch (error) {
      setDataError(error.message);
    }
  };

  const handleDeleteManagementSession = (id) => {
    if (!canManageManagementSessions) return;
    setManagementSessions(deleteManagementSession(id));
  };

  const handleMarkClassComplete = async (id) => {
    const classItem = classes.find((item) => String(item.id) === String(id));
    if (classItem?.status !== "Ended") {
      setDataError("End the class before marking it Completed.");
      return;
    }
    try {
      const updatedClass = await updateStoredClass(id, { status: "Completed" });
      setClasses((currentClasses) =>
        currentClasses.map((classItem) =>
          classItem.id === id ? updatedClass : classItem
        )
      );
      setDataError("");
    } catch (error) {
      setDataError(error.message);
    }
  };

  const handleMarkManagementComplete = (id) => {
    setManagementSessions((currentSessions) =>
      saveManagementSessions(
        currentSessions.map((session) =>
          session.id === id ? { ...session, status: "Completed" } : session
        )
      )
    );
  };

  const handleCreateUserAccount = async (account) => {
    if (!isAdmin) return null;
    let accountToSave = account;
    if (account.role === "Student") {
      const savedStudent = await createStoredStudent({
        id: Date.now(),
        firstName: account.firstName,
        lastName: account.lastName,
        email: account.email,
        phone: account.phone,
        language: "English",
        course: "Defensive Driving",
        username: account.userId,
        password: account.temporaryPassword,
        status: account.status,
      });
      setStudents((currentStudents) => [savedStudent, ...currentStudents]);
      accountToSave = { ...account, studentId: savedStudent.id };
    }
    const result = await createUserAccount(accountToSave);
    setUserAccounts(result.accounts);
    if (result.account.accountEmailStatus === "Failed") {
      setDataError(`User created, but the account email failed: ${result.account.accountEmailError}`);
    } else {
      setDataError("");
    }
    return result.account;
  };

  const handleDeleteUserAccount = (id) => {
    if (!isAdmin) return;
    setUserAccounts(deleteUserAccount(id));
  };

  const handleSaveStudentLanguage = async (studentId, language) => {
    if (studentId == null) return false;

    saveStudentLanguage(studentId, language);
    const updatedStudent = await updateStoredStudent(studentId, { language });
    if (!updatedStudent) return false;
    setStudents((currentStudents) =>
      currentStudents.map((student) =>
        String(student.id) === String(studentId)
          ? { ...student, ...updatedStudent, language }
          : student
      )
    );
    setUserAccounts(getUserAccounts());
    setLiveCaption((currentCaption) => ({
      ...currentCaption,
      language,
      text: "",
    }));
    return true;
  };

  const handleCaptionChange = (caption, classroomData) => {
    setLiveCaption(caption);
    if (!caption.text) return;
    setCaptionHistory((currentHistory) => {
      return [...currentHistory, {
        ...caption,
        id: `${caption.createdAt || Date.now()}-${currentHistory.length}`,
        createdAt: caption.createdAt || new Date().toISOString(),
      }].slice(-50);
    });

    publishCaption({
      roomName: classroomData.roomName,
      classId: classroomData.id ?? null,
      originalText: caption.sourceText,
      language: caption.language,
      translatedText: caption.text,
      requestedLanguage: caption.requestedLanguage,
      translationUnavailable: caption.translationUnavailable,
    }).catch((error) => {
      console.error("Unable to publish classroom caption", error);
      setDataError("Caption was translated locally but could not be shared with students.");
    });
  };

  const refreshClassForJoin = async (classData) => {
    if (!classData?.id) return classData;
    const refreshedClasses = await getClasses();
    setClasses(refreshedClasses);
    return refreshedClasses.find((classItem) => String(classItem.id) === String(classData.id)) || classData;
  };

  const openClassroom = async (classData) => {
    let joinClass = classData;
    try {
      joinClass = await refreshClassForJoin(classData);
    } catch {
      // Use the currently loaded class if a transient refresh fails.
    }
    const availability = getJoinAvailability(joinClass);
    if (!availability.isOpen) {
      window.alert(availability.message);
      return false;
    }
    setActiveClassroom(joinClass || classes[0] || null);
    setRequestedClassId(String(joinClass?.id || classes[0]?.id || ""));
    setBrowserClassPath(joinClass?.id || classes[0]?.id);
    navigateTo("classroom");
    return true;
  };

  const handleStartClass = async (classData) => {
    if (!canStartClasses) return false;
    if (classData.status !== "Scheduled" && classData.status !== "Live") {
      setDataError("Only a Scheduled class can be started.");
      return false;
    }
    let startClass = classData;
    try {
      startClass = await refreshClassForJoin(classData);
    } catch {
      // The existing class object can still be used if refresh is unavailable.
    }
    const availability = getJoinAvailability(startClass, new Date(), true);
    if (!availability.isOpen) {
      window.alert(availability.message);
      return false;
    }

    try {
      const liveClass = startClass.status === "Live"
        ? startClass
        : await updateStoredClass(startClass.id, { status: "Live" });
      setClasses((currentClasses) =>
        currentClasses.map((classItem) =>
          String(classItem.id) === String(liveClass.id) ? liveClass : classItem
        )
      );
      setDataError("");
      setActiveClassroom(liveClass);
      setRequestedClassId(String(liveClass.id));
      setBrowserClassPath(liveClass.id);
      navigateTo("classroom");
      return true;
    } catch (error) {
      setDataError(error.message);
      return false;
    }
  };

  const handleEndClass = async () => {
    if (!(role === "Admin" || role === "Instructor") || activeClassroom?.status !== "Live") return;
    try {
      const endedClass = await updateStoredClass(activeClassroom.id, { status: "Ended" });
      setClasses((currentClasses) => currentClasses.map((classItem) =>
        String(classItem.id) === String(endedClass.id) ? endedClass : classItem
      ));
      setLiveCaption((caption) => ({ ...caption, text: "" }));
      setCaptionHistory([]);
      setActiveClassroom(null);
      setRequestedClassId("");
      setBrowserClassPath("", { replace: true });
      navigationHistory.current = [];
      setScreen("classes");
      setDataError("");
    } catch (error) {
      setDataError(error.message);
    }
  };

  const handleSaveCertificate = async (certificate) => {
    const completedAssignment = assignments.find(
      (assignment) =>
        String(assignment.id) === String(certificate.assignmentId) &&
        assignment.status === "Completed"
    );
    if (!completedAssignment) {
      throw new Error("Mark assignment completed before uploading certificate.");
    }

    const completedClass = classes.find(
      (classItem) => String(classItem.id) === String(completedAssignment.classId)
    );
    if (completedClass?.seriesId) {
      const seriesClassIds = new Set(
        classes
          .filter((classItem) => classItem.seriesId === completedClass.seriesId)
          .map((classItem) => String(classItem.id))
      );
      const requiredAssignments = assignments.filter(
        (assignment) => String(assignment.studentId) === String(completedAssignment.studentId) &&
          seriesClassIds.has(String(assignment.classId))
      );
      if (!requiredAssignments.length || requiredAssignments.some((assignment) => assignment.status !== "Completed")) {
        throw new Error("Complete every required session in this recurring series before uploading a certificate.");
      }
    }

    const savedCertificate = await saveCertificate({
      ...certificate,
      completionDate: completedAssignment.completionDate,
    });
    setCertificates(getCertificates());
    return savedCertificate;
  };

  const assignedStudents = assignments.map((assignment) => {
    const student = students.find(
      (item) => String(item.id) === String(assignment.studentId)
    );
    const classItem = classes.find(
      (item) => String(item.id) === String(assignment.classId)
    );

    return {
      ...assignment,
      student,
      classItem,
      studentName:
        assignment.studentName ||
        (student ? `${student.firstName} ${student.lastName}` : "Unknown Student"),
      className: assignment.className || classItem?.className || "Unknown Class",
      course: assignment.course || classItem?.courseType || student?.course || "Defensive Driving",
      language: student?.language || classItem?.language || "English",
      attendanceStatus: attendanceStatus(attendance[assignment.id]),
      attendanceRecord: attendance[assignment.id] || null,
      completionStatus: assignment.status || "Not Started",
      completionDate: assignment.completionDate || null,
    };
  });

  const currentStudent =
    students.find((student) => String(student.id) === String(currentStudentId)) ||
    (role === "Student"
      ? students.find((student) =>
          String(student.id) === String(authenticatedUser?.studentId) ||
          String(student.username || "").toLowerCase() === String(authenticatedUser?.userId || "").toLowerCase()
        )
      : students[0]) ||
    null;

  const currentStudentAssignments = currentStudent
    ? assignedStudents.filter(
        (assignment) => String(assignment.studentId) === String(currentStudent.id)
      )
    : [];

  const activeLanguageCount = new Set(
    [
      ...students.map((student) => student.language),
      ...classes.map((classItem) => classItem.language),
    ].filter(Boolean)
  ).size;
  const completedCourseCount = assignments.filter(
    (assignment) => assignment.status === "Completed"
  ).length;
  const presentAttendanceCount = Object.values(attendance).filter(
    (record) => attendanceStatus(record) === "Present"
  ).length;
  const visibleManagementSessions = managementSessions.filter((session) =>
    canRoleViewManagementSession(role, session)
  );

  const handleClearLocalTestData = async () => {
    if (!isAdmin) return;
    const confirmed = window.confirm(
      "Clear local test students, classes, assignments, user accounts, management sessions, and email schedules/logs?"
    );
    if (!confirmed) return;

    await clearLocalTestData();
    window.location.reload();
  };

  const handleLogin = () => {
    // Always read auth storage at submit time. Another tab may have created or
    // updated this student after the login page was opened.
    const latestAccounts = getUserAccounts();
    setUserAccounts(latestAccounts);
    const account = authenticateUser(latestAccounts, loginUserId, loginPassword);
    if (!account) {
      setLoginError("Invalid username or password.");
      return;
    }

    navigationHistory.current = [];
    setIsStudentPreview(false);
    setAuthenticatedUser(account);
    acknowledgeDefaultAdminCredentials(account);
    setRole(account.role);
    setLoginError("");
    setLoginPassword("");
    if (account.role === "Student") {
      const matchedStudent = students.find(
        (student) => String(student.id) === String(account.studentId) ||
          String(student.username || "").toLowerCase() === String(account.userId).toLowerCase()
      );
      const nextStudent = matchedStudent || null;
      setCurrentStudentId(nextStudent?.id ?? null);
      setLiveCaption((currentCaption) => ({
        ...currentCaption,
        language: nextStudent?.language || "English",
        text: "",
      }));
      setScreen(requestedClassId ? "login" : "studentPortal");
      return;
    }

    setScreen(requestedClassId ? "login" : "dashboard");
  };

  const navigateTo = (nextScreen) => {
    if (role === "Student" && nextScreen !== "studentPortal" && nextScreen !== "classroom") {
      if (screen !== "studentPortal") navigationHistory.current.push(screen);
      setScreen("studentPortal");
      return;
    }

    if (nextScreen === screen) return;
    if (nextScreen !== "classroom" && classIdFromPath()) {
      setRequestedClassId("");
      setBrowserClassPath("", { replace: true });
    }
    if (screen !== "login") navigationHistory.current.push(screen);
    if (isStudentPreview && !["studentPortal", "classroom"].includes(nextScreen)) {
      setIsStudentPreview(false);
    }
    setScreen(nextScreen);
  };

  const goBack = () => {
    if (isStudentPreview && screen === "studentPortal") setIsStudentPreview(false);
    const previousScreen = navigationHistory.current.pop();
    const fallback = role === "Student" ? "studentPortal" : "dashboard";
    setRequestedClassId("");
    if (classIdFromPath()) setBrowserClassPath("", { replace: true });
    setScreen(previousScreen && canAccessScreen(role, previousScreen) ? previousScreen : fallback);
  };

  const goHome = () => {
    const homeScreen = role === "Student" ? "studentPortal" : "dashboard";
    setIsStudentPreview(false);
    setRequestedClassId("");
    if (classIdFromPath()) setBrowserClassPath("", { replace: true });
    if (screen !== homeScreen) navigationHistory.current.push(screen);
    setScreen(homeScreen);
  };

  const returnFromStudentPreview = () => {
    setIsStudentPreview(false);
    navigationHistory.current = [];
    setScreen("dashboard");
  };

  const handleSignOut = () => {
    navigationHistory.current = [];
    setIsStudentPreview(false);
    setCurrentStudentId(null);
    setLoginUserId("");
    setLoginPassword("");
    setLoginError("");
    setSelectedRosterClassId("");
    setActiveClassroom(null);
    setDataError("");
    setAuthenticatedUser(null);
    setRole("");
    setScreen("login");
  };

  const renderDashboard = () => {
    const dashboardTitle = role === "Instructor" ? "Instructor Dashboard" : `${role} Dashboard`;
    const dashboardCopy =
      role === "Instructor"
        ? "Review assigned classes, attendance, translation support, and classroom access."
        : "Manage classes, students, attendance, and communication support.";

    return (
      <>
        <div className="topbar">
          <div>
            <h1>{dashboardTitle} DEMO</h1>
            <p>{dashboardCopy} {DEMO_NOTE}</p>
          </div>
          <div className="topbar-actions">
            {role === "Admin" && (
              <button type="button" className="secondary-action" onClick={handleClearLocalTestData}>
                Clear Local Test Data
              </button>
            )}
            {(role === "Admin" || role === "Instructor") && classes.length > 0 && (
              <ClassJoinControls session={classes[0]} role={role} onJoin={handleStartClass} />
            )}
          </div>
        </div>

        {visibleManagementSessions.length > 0 && (
          <section className="content-card management-dashboard-section">
            <div className="section-heading">
              <div>
                <h2>Management Training Sessions</h2>
                <p>Scheduled internal meetings and training available to your role.</p>
              </div>
              <button type="button" className="secondary-action" onClick={() => navigateTo("management")}>
                View All
              </button>
            </div>
            <div className="management-session-grid">
              {visibleManagementSessions.map((session) => (
                <article className="schedule-event" key={session.id}>
                  <div className="schedule-event-header">
                    <div>
                      <strong>{session.title}</strong>
                      <span>{session.meetingType}</span>
                    </div>
                    <span className="status-pill">{session.status || "Scheduled"}</span>
                  </div>
                  <div className="schedule-event-meta">
                    <span>Host: {session.hostName || "Unassigned"}</span>
                    <span>{session.date || "Date TBD"} at {formatSessionTime(session.time)}</span>
                  </div>
                  <div className="schedule-actions">
                    <ClassJoinControls
                      session={session}
                      role={role}
                      management
                      onJoin={(session) => joinManagementSession(session, { role })}
                    />
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <div className="stat-grid">
          <div className="stat-card">
            <h3>Total Students</h3>
            <strong>{students.length}</strong>
          </div>

          <div className="stat-card">
            <h3>Total Classes</h3>
            <strong>{classes.length}</strong>
          </div>

          <div className="stat-card">
            <h3>Total Assignments</h3>
            <strong>{assignments.length}</strong>
          </div>

          <div className="stat-card">
            <h3>Languages Supported</h3>
            <strong>{activeLanguageCount}</strong>
          </div>

          <div className="stat-card">
            <h3>Completed Courses</h3>
            <strong>{completedCourseCount}</strong>
          </div>

          <div className="stat-card">
            <h3>Students Present</h3>
            <strong>{presentAttendanceCount}</strong>
          </div>
        </div>

        {role !== "Instructor" && (
          <section className="content-card">
            <div className="section-heading">
              <div>
                <h2>Student Login Generator</h2>
                <p>Create student access details from the frontend.</p>
              </div>
              {isAdmin && <button onClick={() => navigateTo("students")}>Generate Student</button>}
            </div>

            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>User ID</th>
                  <th>Password</th>
                  <th>Language</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {students.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="empty-table-cell">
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
                      <td>
                        <span className="status-pill">{student.status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        )}
      </>
    );
  };

  const renderScreen = () => {
    if (role === "Student" && screen !== "studentPortal" && screen !== "classroom") {
      return null;
    }

    if (screen === "userAccounts" && role !== "Admin") {
      return <RestrictedScreen />;
    }

    if (!canAccessScreen(role, screen)) {
      return <RestrictedScreen />;
    }

    if (screen === "dashboard") return renderDashboard();

    if (screen === "schedule") {
      return (
        <SchedulePage
          classes={classes}
          managementSessions={visibleManagementSessions}
          onStartClassroom={handleStartClass}
          currentRole={role}
          onMarkClassComplete={handleMarkClassComplete}
          onMarkManagementComplete={handleMarkManagementComplete}
        />
      );
    }

    if (screen === "students") {
      return (
        <StudentsPage
          students={students}
          canManageRecords={isAdmin}
          onCreateStudent={handleCreateStudent}
          onDeleteStudent={handleDeleteStudent}
        />
      );
    }

    if (screen === "classes") {
      return (
        <ClassesPage
          classes={classes}
          canManageRecords={canManageClasses}
          canStartClasses={canStartClasses}
          currentRole={role}
          onCreateClass={handleCreateClass}
          onDeleteClass={handleDeleteClass}
          onStartClass={handleStartClass}
        />
      );
    }

    if (screen === "assign") {
      return (
        <AssignStudentsPage
          students={students}
          classes={classes}
          assignments={assignments}
          canDeleteRecords={isAdmin}
          onCreateAssignment={handleCreateAssignment}
          onDeleteAssignment={handleDeleteAssignment}
        />
      );
    }

    if (screen === "attendance") {
      return (
        <AttendancePage
          assignments={assignedStudents}
          attendance={attendance}
          onUpdateAttendance={handleUpdateAttendance}
          onUpdateAssignmentStatus={handleUpdateAssignmentStatus}
          canManageCompletion={role === "Admin" || role === "Staff"}
        />
      );
    }

    if (screen === "classRoster") {
      return (
        <ClassRosterPage
          classes={classes}
          assignments={assignedStudents}
          certificates={certificates}
          attendance={attendance}
          selectedClassId={selectedRosterClassId}
          onSelectedClassChange={setSelectedRosterClassId}
          onUpdateAttendance={handleUpdateAttendance}
          onUpdateAssignmentStatus={handleUpdateAssignmentStatus}
          onUploadCertificate={handleSaveCertificate}
          onOpenStudentPortal={(studentId) => {
            setCurrentStudentId(studentId);
            setIsStudentPreview(true);
            navigateTo("studentPortal");
          }}
          onJoinClass={openClassroom}
          currentRole={role}
        />
      );
    }

    if (screen === "management") {
      return (
        <ManagementTrainingPage
          sessions={visibleManagementSessions}
          canManageRecords={canManageManagementSessions}
          onCreateSession={handleCreateManagementSession}
          onDeleteSession={handleDeleteManagementSession}
          currentRole={role}
        />
      );
    }

    if (screen === "email") {
      return (
        <EmailCenterPage
          students={students}
          classes={classes}
          assignments={assignments}
          certificates={certificates}
          onUploadCertificate={handleSaveCertificate}
        />
      );
    }

    if (screen === "userAccounts") {
      return (
        <UserAccountsPage
          accounts={userAccounts}
          currentRole={role}
          onCreateAccount={handleCreateUserAccount}
          onDeleteAccount={handleDeleteUserAccount}
        />
      );
    }

    return renderDashboard();
  };

  if (!authenticatedUser) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="brand-section">
            <img src={logo} alt="Green Light Drivers Logo" className="company-logo" />
            <div>
              <h1>Green Light Drivers DEMO</h1>
              <p>Virtual Classroom Portal</p>
            </div>
          </div>

          <DemoBadge />

          <div className="notice-box">Secure demo access uses the sample accounts below. {DEMO_NOTE}</div>

          <div className="demo-credentials-card" aria-label="Demo login credentials">
            <strong>Demo Credentials</strong>
            <div><span>Admin</span><code>demo-admin / demo123</code></div>
            <div><span>Instructor</span><code>demo-instructor / demo123</code></div>
            <div><span>Student</span><code>demo-student / demo123</code></div>
          </div>

          <form className="login-form" onSubmit={(event) => { event.preventDefault(); handleLogin(); }}>
            <label htmlFor="login-user-id">User ID</label>
            <input
              id="login-user-id"
              autoComplete="username"
              placeholder="Enter your user ID"
              value={loginUserId}
              onChange={(event) => setLoginUserId(event.target.value)}
            />

            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={loginPassword}
              onChange={(event) => setLoginPassword(event.target.value)}
            />

            {loginError && <p className="login-error" role="alert">{loginError}</p>}

            <button className="login-btn" type="submit">Sign In</button>
          </form>
        </div>

        <div className="hero-panel">
          <div className="hero-badge">DEMO Portfolio Showcase</div>
          <h2>Online Class Access Demo</h2>
          <p>Sign in to explore a sanitized classroom workflow with fake sample records only.</p>
          <div className="hero-features">
            <div><strong>Live Classes</strong><span>Instructor-led virtual sessions</span></div>
            <div><strong>Translation Support</strong><span>Captions for multiple languages</span></div>
            <div><strong>Attendance Tracking</strong><span>Simple class participation records</span></div>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "studentPortal" || (role === "Student" && screen !== "classroom")) {
    return (
      <div className="dashboard-page student-dashboard-page">
        <Sidebar role={isStudentPreview ? role : "Student"} screen="studentPortal" onNavigate={navigateTo} />
        <main className="dashboard-main student-dashboard-main">
          <GlobalNavigation
            onBack={goBack}
            onHome={goHome}
            onSignOut={handleSignOut}
            homeLabel={role === "Student" ? "Student Portal" : "Dashboard"}
          />
          <div className="demo-inline-note">
            <strong>Student Portal DEMO</strong>
            <span>{DEMO_NOTE}</span>
          </div>
          <StudentPortalPage
            key={currentStudent?.id || "missing-student"}
            student={currentStudent}
            assignments={currentStudentAssignments}
            certificates={certificates}
            attendance={attendance}
            onSaveLanguage={handleSaveStudentLanguage}
            onCheckIn={handleStudentCheckIn}
            isPreviewMode={isStudentPreview}
            onJoinClass={openClassroom}
            onBack={goBack}
            onReturnToStaffDashboard={returnFromStudentPreview}
            onSignOut={handleSignOut}
          />
        </main>
      </div>
    );
  }

  if (screen === "classroom") {
    const classroomData = activeClassroom || currentStudentAssignments[0]?.classItem || classes[0];
    if (!classroomData) {
      return (
        <main className="content-card">
          <h1>No classroom selected</h1>
          <p>Create or select a scheduled class before opening the classroom.</p>
          <button type="button" onClick={goBack}>Back</button>
        </main>
      );
    }
    const classroomAssignments = assignedStudents.filter(
      (assignment) => !classroomData.id || String(assignment.classId) === String(classroomData.id)
    );
    const selectedCaptionLanguage = role === "Student"
      ? currentStudent?.language || "English"
      : liveCaption.language || classroomAssignments[0]?.language || "English";
    const classroomHasEnded = ["Ended", "Completed"].includes(classroomData.status);
    const classroomIsLive = classroomData.status === "Live";

    return (
      <div
        className={`classroom-page ${
          role === "Student" ? "student-classroom-page" : ""
        }`}
      >
        <div className="classroom-header">
          <div className="classroom-brand">
            <img src={logo} alt="Green Light Drivers Logo" />
            <div>
              <h1>Green Light Drivers Virtual Classroom</h1>
              <p>{classroomData.className} - DEMO</p>
            </div>
          </div>

          <div className="classroom-header-actions">
            <button onClick={goBack}>← Back</button>
            <button onClick={goHome}>{role === "Student" ? "Student Portal" : "Dashboard"}</button>
            <button onClick={handleSignOut}>Sign Out</button>
          </div>
        </div>

        <div className="demo-inline-note classroom-demo-note">
          <strong>Classroom DEMO</strong>
          <span>{DEMO_NOTE}</span>
        </div>

        {classroomHasEnded ? (
          <section className="content-card classroom-closed-message" role="status">
            <h2>This class has ended.</h2>
            <p>Attendance is locked for this session.</p>
            <button type="button" onClick={goHome}>
              Return to {role === "Student" ? "Student Portal" : "Dashboard"}
            </button>
          </section>
        ) : !classroomIsLive ? (
          <section className="content-card classroom-closed-message" role="status">
            <h2>This class is scheduled.</h2>
            <p>Stay on this page. The classroom will open after your instructor starts the class.</p>
          </section>
        ) : (
        <div className={`production-classroom-grid ${role === "Student" ? "student-production-classroom" : ""}`}>
          <main className="classroom-media-column">
            <div className="video-panel">
              <ClassroomVideo
                classData={classroomData}
                displayName={role === "Student" ? `${currentStudent?.firstName || "Student"} ${currentStudent?.lastName || ""}`.trim() : `${role} User`}
                email={currentStudent?.email || authenticatedUser?.email || ""}
                userId={authenticatedUser?.userId || currentStudent?.username || ""}
                role={role}
              />
            </div>
            {role === "Student" ? (
              <StudentCaptionChannel
                key={classroomData.roomName}
                roomName={classroomData.roomName}
                preferredLanguage={selectedCaptionLanguage}
              />
            ) : (
              <>
                <CurrentCaptionOverlay caption={liveCaption} language={selectedCaptionLanguage} />
                <CaptionHistory history={captionHistory} />
              </>
            )}
          </main>

          {role !== "Student" && (
            <aside className="side-panel instructor-classroom-panel">
              <h2>Class Controls</h2>

              <button className="panel-action" onClick={() => navigateTo("attendance")}>
                Start Attendance
              </button>
              <button className="panel-action" onClick={handleEndClass}>
                End Class
              </button>

              <h2>Assigned Student Languages</h2>

              {classroomAssignments.length === 0 ? (
                <p className="empty-state">No assigned students yet.</p>
              ) : (
                classroomAssignments.map((assignment) => (
                  <div className="attendance-row" key={assignment.id}>
                    <span>
                      {assignment.studentName}
                      <small>{assignment.language}</small>
                    </span>
                    <strong>{assignment.language}</strong>
                  </div>
                ))
              )}

              <LiveCaptionPanel
                key={classroomAssignments[0]?.language || "English"}
                initialLanguage={classroomAssignments[0]?.language || "English"}
                onCaptionChange={(caption) => handleCaptionChange(caption, classroomData)}
              />
            </aside>
          )}
        </div>
        )}
      </div>
    );
  }

  if (screen !== "login") {
    return (
      <div className="dashboard-page">
        <Sidebar role={role} screen={screen} onNavigate={navigateTo} />
        <main className="dashboard-main">
          <GlobalNavigation onBack={goBack} onHome={goHome} onSignOut={handleSignOut} />
          {databaseConnected === true && (
            <div className="database-status-banner database-connected-banner" role="status">
              Database connected
            </div>
          )}
          {databaseConnected === false && (
            <div className="local-data-banner" role="status">
              Using local data mode. Backend database not connected yet.
            </div>
          )}
          <div className="demo-inline-note">
            <strong>Dashboard DEMO</strong>
            <span>{DEMO_NOTE}</span>
          </div>
          {dataError && <div className="data-error-banner">{dataError}</div>}
          {renderScreen()}
        </main>
      </div>
    );
  }

  return null;
}

export default App;
