import { apiRequest } from "./apiClient";
import { generateUserAccountEmail } from "./userAccountEmailService";

const USER_ACCOUNTS_STORAGE_KEY = "greenLightDrivers.userAccounts";
const ACCOUNT_RESET_VERSION_KEY = "greenLightDrivers.accountResetVersion";
const DEFAULT_ADMIN_PENDING_KEY = "greenLightDrivers.defaultAdminCredentialsPending";
const CURRENT_ACCOUNT_RESET_VERSION = "2026-06-real-login-v1";
const DEFAULT_ADMIN_USER_ID = "oatilade776";
const DEFAULT_ADMIN_PASSWORD = "GLD-ADMIN-138817";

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
  let admin = accounts.find((account) => account.isDefaultAdmin);

  if (!admin) {
    admin = {
      id: `admin-${Date.now()}`,
      firstName: "Osho",
      lastName: "Atilade",
      email: "",
      phone: "",
      role: "Admin",
      status: "Active",
      userId: DEFAULT_ADMIN_USER_ID,
      temporaryPassword: DEFAULT_ADMIN_PASSWORD,
      accountEmailStatus: "Not Sent",
      isDefaultAdmin: true,
      createdAt: new Date().toISOString(),
    };
    accounts = [...accounts, admin];
    localStorage.setItem(DEFAULT_ADMIN_PENDING_KEY, "true");
  } else {
    accounts = accounts.map((account) => {
      if (!account.isDefaultAdmin) return account;
      admin = {
        ...account,
        status: "Active",
        userId: DEFAULT_ADMIN_USER_ID,
        temporaryPassword: DEFAULT_ADMIN_PASSWORD,
      };
      return admin;
    });
  }

  // Preserve every existing staff/student account while ensuring the hidden
  // recovery administrator always exists and retains stable login details.
  accounts = writeUserAccounts(accounts);
  localStorage.setItem(ACCOUNT_RESET_VERSION_KEY, CURRENT_ACCOUNT_RESET_VERSION);

  const bootstrapAdmin = localStorage.getItem(DEFAULT_ADMIN_PENDING_KEY) === "true"
    ? admin
    : null;
  return { accounts, bootstrapAdmin };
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
