import { useState } from "react";
import { generateUserAccountEmail } from "../services/userAccountEmailService";
import { generateTemporaryPassword, generateUserId } from "../services/userAccountService";

const initialForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  role: "Staff",
  status: "Active",
};

function UserAccountsPage({ accounts, currentRole, onCreateAccount, onDeleteAccount }) {
  const [form, setForm] = useState(initialForm);
  const [selectedPreview, setSelectedPreview] = useState(null);
  const [accountMessage, setAccountMessage] = useState(null);
  const visibleAccounts = accounts.filter((account) => account.role !== "Student");

  if (currentRole !== "Admin") {
    return (
      <section className="content-card restricted-card">
        <h1>Access restricted. Admin permission required.</h1>
      </section>
    );
  }

  const generateAccount = async () => {
    if (!form.firstName || !form.lastName || !form.email) return;

    const newAccount = {
      id: Date.now(),
      ...form,
      userId: generateUserId(form.firstName, form.lastName, accounts),
      temporaryPassword: generateTemporaryPassword(form.role),
    };

    setAccountMessage(null);
    const savedAccount = await onCreateAccount(newAccount);
    if (!savedAccount) return;
    setAccountMessage({
      type: savedAccount.accountEmailStatus === "Sent" ? "success" : "error",
      text: savedAccount.accountEmailStatus === "Sent"
        ? "User account created and login details emailed."
        : `User account created, but the email failed: ${savedAccount.accountEmailError || "Please try again from Email Center."}`,
    });
    setForm(initialForm);
  };

  const previewAccountEmail = (account) => {
    setSelectedPreview(account.accountEmail || generateUserAccountEmail(account));
  };

  return (
    <div>
      <h1>User Accounts</h1>
      <p className="small-text">
        Generate credentials used to sign in to the appropriate portal.
      </p>
      {accountMessage && (
        <p className={accountMessage.type === "success" ? "email-success" : "email-warning"} role="status">
          {accountMessage.text}
        </p>
      )}

      <div className="student-form">
        <input
          placeholder="First Name"
          value={form.firstName}
          onChange={(e) => setForm({ ...form, firstName: e.target.value })}
        />

        <input
          placeholder="Last Name"
          value={form.lastName}
          onChange={(e) => setForm({ ...form, lastName: e.target.value })}
        />

        <input
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />

        <input
          placeholder="Phone"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />

        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
        >
          <option>Staff</option>
          <option>Instructor</option>
          <option>Admin</option>
        </select>

        <select
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
        >
          <option>Active</option>
          <option>Inactive</option>
        </select>

        <button onClick={generateAccount}>Generate User Account</button>
      </div>

      <div className="content-card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Role</th>
              <th>User ID</th>
              <th>Temporary Password</th>
              <th>Status</th>
              <th>Account Email Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {visibleAccounts.length === 0 ? (
              <tr>
                <td colSpan="9" className="empty-table-cell">
                  No user accounts generated yet.
                </td>
              </tr>
            ) : (
              visibleAccounts.map((account) => (
                <tr key={account.id}>
                  <td>
                    {account.firstName} {account.lastName}
                  </td>
                  <td>{account.email}</td>
                  <td>{account.phone}</td>
                  <td>{account.role}</td>
                  <td>{account.userId}</td>
                  <td>{account.temporaryPassword}</td>
                  <td>
                    <span className="status-pill">{account.status}</span>
                  </td>
                  <td>
                    <span className="status-pill">
                      {account.accountEmailStatus || "Pending"}
                    </span>
                  </td>
                  <td>
                    <button onClick={() => previewAccountEmail(account)}>
                      Preview Email
                    </button>{" "}
                    {account.isDefaultAdmin ? (
                      <span className="status-pill">Protected</span>
                    ) : (
                      <button onClick={() => onDeleteAccount(account.id)}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <section className="content-card user-account-email-preview">
        <div className="section-heading">
          <div>
            <h2>User Account Email Preview</h2>
            <p>Preview the login details sent through the backend Gmail service.</p>
          </div>
        </div>

        {selectedPreview ? (
          <div className="email-preview-box">
            <p><strong>Type:</strong> {selectedPreview.emailType}</p>
            <p><strong>To:</strong> {selectedPreview.to}</p>
            <p><strong>Subject:</strong> {selectedPreview.subject}</p>
            <pre>{selectedPreview.body}</pre>
          </div>
        ) : (
          <p className="empty-state">Choose Preview Email to review login details.</p>
        )}
      </section>
    </div>
  );
}

export default UserAccountsPage;
