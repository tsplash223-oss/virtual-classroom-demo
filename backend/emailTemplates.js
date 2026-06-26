function value(input, fallback = "Not available") {
  const normalized = String(input ?? "").trim();
  return normalized || fallback;
}

function personName(data) {
  return value(
    data.name || `${data.firstName || ""} ${data.lastName || ""}`.trim(),
    "Student"
  );
}

export function accountCreatedTemplate(data) {
  const isTeamAccount = Boolean(data.role || data.userId || data.temporaryPassword);
  const name = personName(data);

  if (isTeamAccount) {
    return {
      subject: "Your Green Light Drivers Staff Portal Login Details",
      body: `Hello ${name},

Your Green Light Drivers portal account has been created.

Account Information:

Role: ${value(data.role)}
Username: ${value(data.userId || data.username)}
Temporary Password: ${value(data.temporaryPassword || data.password)}

Please keep your login information secure.

If you have any questions, please contact the administrator.

Thank you,

Admin
Green Light Drivers Ed & DUI School LLC`,
    };
  }

  return {
    subject: "Welcome to Green Light Drivers - Your Student Account Information",
    body: `Hello ${name},

Welcome to Green Light Drivers.

Your student account has been created and you are now registered for online class access.

Account Information:

Username: ${value(data.username)}
Password: ${value(data.password)}

Assigned Course:
${value(data.courseName || data.course, "Green Light Drivers Course")}

Please keep your login information secure.

If you have any questions, please contact our office.

Thank you for choosing Green Light Drivers.

Green Light Drivers Driving School`,
  };
}

export function classReminderTemplate(data) {
  return {
    subject: "Reminder: Your Green Light Drivers Class Is Scheduled",
    body: `Hello ${personName(data)},

This is a friendly reminder that your Green Light Drivers course is scheduled soon.

Class Information:

Course: ${value(data.courseName || data.className, "Green Light Drivers Course")}
Date: ${value(data.classDate, "To be announced")}
Time: ${value(data.classTime, "To be announced")}

Join Class:
${value(data.joinLink)}

Please log in to your Green Light Drivers portal and click Join Class.

Please make sure you have access to a computer, tablet, or smartphone with internet access before class begins.

If you have questions before your class, please contact our office.

We look forward to seeing you in class.

Green Light Drivers Driving School`,
  };
}

export function startingSoonTemplate(data) {
  return {
    subject: "Your Class Begins Soon - Join Information",
    body: `Hello ${personName(data)},

Your Green Light Drivers class will begin in approximately 30 minutes.

Class Information:

Course: ${value(data.courseName || data.className, "Green Light Drivers Course")}
Date: ${value(data.classDate, "To be announced")}
Time: ${value(data.classTime, "To be announced")}

Join Class:
${value(data.joinLink)}

Please log in to your Green Light Drivers portal and click Join Class.

Please log in a few minutes early to ensure your audio and internet connection are working properly.

We look forward to having you in class.

Green Light Drivers Driving School`,
  };
}

export function certificateTemplate() {
  return {
    subject: "Green Light Drivers Ed & DUI School Course Completion Certificate",
    body: `Congratulations on successfully completing your course at Green Light Drivers Ed & DUI School LLC.

Attached is your Certificate of Completion for your records. Please print the certificate, sign it, and insert the date of completion for your use.

We would greatly appreciate your feedback regarding your experience with our services:

https://share.google/6lJhghAKvHT26Me23

Thank you for choosing Green Light Drivers Ed & DUI School LLC.

Sincerely,

Admin
Green Light Drivers Ed & DUI School LLC`,
  };
}
