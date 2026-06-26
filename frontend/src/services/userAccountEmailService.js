const USER_ACCOUNT_EMAIL_TEMPLATE = {
  subject: "Your Green Light Drivers Staff Portal Login Details",
  body: `Hello {{UserName}},

Your Green Light Drivers portal account has been created.

Account Information:

Role: {{Role}}
Username: {{Username}}
Temporary Password: {{Password}}

Please keep your login information secure.

If you have any questions, please contact the administrator.

Thank you,

Admin
Green Light Drivers Ed & DUI School LLC`,
};

function replaceVariables(text, variables) {
  return Object.entries(variables).reduce(
    (result, [key, value]) =>
      result.replaceAll(`{{${key}}}`, value || "Not available"),
    text
  );
}

export function generateUserAccountEmail(account) {
  const variables = {
    UserName: `${account.firstName || ""} ${account.lastName || ""}`.trim(),
    Role: account.role,
    Username: account.userId,
    Password: account.temporaryPassword,
  };

  return {
    to: account.email || "No email on file",
    subject: replaceVariables(USER_ACCOUNT_EMAIL_TEMPLATE.subject, variables),
    body: replaceVariables(USER_ACCOUNT_EMAIL_TEMPLATE.body, variables),
    emailType: "User Account Login Details",
  };
}
