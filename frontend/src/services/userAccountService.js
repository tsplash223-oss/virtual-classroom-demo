import { apiRequest } from "./apiClient";
import { generateUserAccountEmail } from "./userAccountEmailService";

const USER_ACCOUNTS_STORAGE_KEY = "greenLightDrivers.userAccounts";
const ACCOUNT_RESET_VERSION_KEY = "greenLightDrivers.accountResetVersion";
const DEFAULT_ADMIN_PENDING_KEY = "greenLightDrivers.defaultAdminCredentialsPending";
const CURRENT_ACCOUNT_RESET_VERSION = "2026-06-public-demo-v1";
const DEMO_PASSWORD = "demo123";

const demoAccounts = [
  {
    id: "demo-admin-account",
    firstName: "Demo",
    lastName: "Admin",
    email: "admin@example.com",
    phone: "",
    role: "Admin",
    status: "Active",
    userId: "demo-admin",
    temporaryPassword: DEMO_PASSWORD,
    accountEmailStatus: "Demo",
    isDefaultAdmin: true,
  },
  {
    id: "demo-instructor-account",
    firstName: "Demo",
    lastName: "Instructor",
    email: "instructor@example.com",
    phone: "",
    role: "Instructor",
    status: "Active",
    userId: "demo-instructor",
    temporaryPassword: DEMO_PASSWORD,
    accountEmailStatus: "Demo",
  },
  {
    id: "demo-student-account",
    studentId: 1,
    firstName: "Alex",
    lastName: "Johnson",
    email: "demo.student@example.com",
    phone: "(555) 010-1000",
    language: "Spanish",
    course: "Defensive Driving",
    role: "Student",
    status: "Active",
    userId: "demo-student",
    password: DEMO_PASSWORD,
    temporaryPassword: DEMO_PASSWORD,
    accountEmailStatus: "Demo",
  },
];

function randomDigits(length) {
  const minimum = 10 ** (length - 1);
  return String(Math.floor(minimum + Math.random() * (9 * minimum)));
}

export function generateUserId(firstName, lastName, existingAccounts = []) {
  const initial = String(firstName || "u").charAt(0).toLowerCase();
  const cleanLastName = String(lastName || "user").toLowerCase().replace(/[^a-z0-9]/g, "");
  let userId;
  do {
    userId = `${initial}${cleanLastName || "user"}${randomDigits(3)}`;
  } while (existingAccounts.some((account) => account.userId?.toLowerCase() === userId));
  return userId;
}

export function generateTemporaryPassword(role = "User") {
  const prefix = role === "Admin" ? "ADMIN" : "USER";
  return `GLD-${prefix}-${randomDigits(6)}`;
}

function readUserAccounts() {
  try {
    const storedAccounts = JSON.parse(localStorage.getItem(USER_ACCOUNTS_STORAGE_KEY) || "[]");
    return Array.isArray(storedAccounts) ? storedAccounts : [];
  } catch {
    return [];
  }
}

function writeUserAccounts(accounts) {
  localStorage.setItem(USER_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  return accounts;
}

export function getUserAccounts() {
  // Future backend swap: return apiRequest("/user-accounts") from apiClient.
  return readUserAccounts();
}

export function initializeUserAccounts() {
  let accounts = readUserAccounts();
  const resetVersion = localStorage.getItem(ACCOUNT_RESET_VERSION_KEY);
  if (resetVersion !== CURRENT_ACCOUNT_RESET_VERSION) {
    accounts = accounts.filter((account) =>
      !account.isDefaultAdmin &&
      !["demo-admin", "demo-instructor", "demo-student"].includes(
        String(account.userId || "").toLowerCase()
      )
    );
  }

  for (const demoAccount of demoAccounts) {
    const existingIndex = accounts.findIndex((account) =>
      String(account.userId || "").toLowerCase() === demoAccount.userId
    );
    const account = {
      ...demoAccount,
      createdAt: accounts[existingIndex]?.createdAt || new Date().toISOString(),
    };
    if (existingIndex >= 0) accounts[existingIndex] = { ...accounts[existingIndex], ...account };
    else accounts.push(account);
  }

  accounts = writeUserAccounts(accounts);
  localStorage.setItem(ACCOUNT_RESET_VERSION_KEY, CURRENT_ACCOUNT_RESET_VERSION);
  localStorage.removeItem(DEFAULT_ADMIN_PENDING_KEY);

  return { accounts, bootstrapAdmin: null };
}

export function acknowledgeDefaultAdminCredentials(account) {
  if (account?.isDefaultAdmin) localStorage.removeItem(DEFAULT_ADMIN_PENDING_KEY);
}

export function authenticateUser(accounts, userId, password) {
  const normalizedUserId = String(userId || "").trim().toLowerCase();
  const suppliedPassword = String(password || "");
  return accounts.find((account) =>
    account.status === "Active" &&
    String(account.userId || "").toLowerCase() === normalizedUserId &&
    String(account.temporaryPassword || account.password || "") === suppliedPassword
  ) || null;
}

export function createStudentLoginAccount(student) {
  const accounts = readUserAccounts();
  const studentUserId = student.userId || student.username;
  const studentPassword = student.password || student.temporaryPassword;
  const existing = accounts.find((account) =>
    String(account.studentId) === String(student.id) ||
    (account.role === "Student" &&
      String(account.userId || "").toLowerCase() === String(studentUserId || "").toLowerCase())
  );
  const account = {
    ...existing,
    id: existing?.id || `student-${student.id}`,
    studentId: student.id,
    firstName: student.firstName,
    lastName: student.lastName,
    email: student.email || "",
    phone: student.phone || "",
    language: student.language || "English",
    course: student.course || "Defensive Driving",
    role: "Student",
    userId: studentUserId,
    password: studentPassword,
    // Keep the legacy field populated while staff accounts still use it.
    temporaryPassword: studentPassword,
    status: student.status || "Active",
    accountEmailStatus: existing?.accountEmailStatus || "Pending",
    createdAt: existing?.createdAt || student.createdAt || new Date().toISOString(),
  };
  const nextAccounts = existing
    ? accounts.map((item) => item.id === existing.id ? account : item)
    : [...accounts, account];
  return writeUserAccounts(nextAccounts);
}

export function synchronizeStudentLoginAccounts(students = []) {
  let accounts = readUserAccounts();
  const studentIds = new Set(students.map((student) => String(student.id)));

  // A deleted student must never retain an active login, including when the
  // deletion happened in the database outside this browser session.
  accounts = accounts.filter((account) =>
    account.role !== "Student" || studentIds.has(String(account.studentId))
  );
  writeUserAccounts(accounts);

  for (const student of students) {
    if (student.id != null && (student.username || student.userId) && (student.password || student.temporaryPassword)) {
      accounts = createStudentLoginAccount(student);
    }
  }

  return accounts;
}

export function deleteStudentLoginAccount(studentId) {
  return writeUserAccounts(readUserAccounts().filter(
    (account) => String(account.studentId) !== String(studentId)
  ));
}

export async function createUserAccount(account) {
  const accounts = readUserAccounts();
  let savedAccount = {
    ...account,
    accountEmail: generateUserAccountEmail(account),
    accountEmailStatus: "Pending",
  };
  writeUserAccounts([...accounts, savedAccount]);

  try {
    await apiRequest("/api/email/send-account-created", {
      method: "POST",
      body: JSON.stringify({
        to: account.email,
        firstName: account.firstName,
        lastName: account.lastName,
        role: account.role,
        userId: account.userId,
        temporaryPassword: account.temporaryPassword,
      }),
    });
    savedAccount = { ...savedAccount, accountEmailStatus: "Sent", accountEmailSentAt: new Date().toISOString() };
  } catch (error) {
    savedAccount = { ...savedAccount, accountEmailStatus: "Failed", accountEmailError: error.message };
  }

  const nextAccounts = readUserAccounts().map((item) => item.id === savedAccount.id ? savedAccount : item);
  writeUserAccounts(nextAccounts);
  return { accounts: nextAccounts, account: savedAccount };
}

export function deleteUserAccount(id) {
  // Future backend swap: DELETE "/user-accounts/:id" and refresh account rows.
  const accounts = readUserAccounts();
  return writeUserAccounts(accounts.filter((account) => account.id !== id));
}
