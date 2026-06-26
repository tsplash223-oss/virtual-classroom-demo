export const emailTemplates = {
  accountCreated: {
    subject: "Welcome to Green Light Drivers – Your Student Account Information",
    body: `Hello {{StudentName}},

Welcome to Green Light Drivers.

Your student account has been created and you are now registered for online class access.

Account Information:

Username: {{Username}}
Password: {{Password}}

Assigned Course:
{{CourseName}}

Please keep your login information secure.

If you have any questions, please contact our office.

Thank you for choosing Green Light Drivers.

Green Light Drivers Driving School`,
  },
  classReminder: {
    subject: "Reminder: Your Green Light Drivers Class Is Scheduled",
    body: `Hello {{StudentName}},

This is a friendly reminder that your Green Light Drivers course is scheduled soon.

Class Information:

Course: {{CourseName}}
Date: {{ClassDate}}
Time: {{ClassTime}}

Join Class:
{{JoinLink}}

Please log in to your Green Light Drivers portal and click Join Class.

Please make sure you have access to a computer, tablet, or smartphone with internet access before class begins.

If you have questions before your class, please contact our office.

We look forward to seeing you in class.

Green Light Drivers Driving School`,
  },
  startingSoon: {
    subject: "Your Class Begins Soon – Join Information",
    body: `Hello {{StudentName}},

Your Green Light Drivers class will begin in approximately 30 minutes.

Class Information:

Course: {{CourseName}}
Date: {{ClassDate}}
Time: {{ClassTime}}

Join Class:
{{JoinLink}}

Please log in to your Green Light Drivers portal and click Join Class.

Please log in a few minutes early to ensure your audio and internet connection are working properly.

We look forward to having you in class.

Green Light Drivers Driving School`,
  },
  completion: {
    subject: "Green Light Drivers Ed & DUI School Course Completion Certificate",
    body: `Congratulations on successfully completing your course at Green Light Drivers Ed & DUI School LLC.

Attached is your Certificate of Completion for your records. Please Print the Certificate, Sign, and insert the Date of completion for your use.

We would greatly appreciate your feedback regarding your experience with our services. If you have a moment, please leave us a review by clicking the link below:

https://share.google/6lJhghAKvHT26Me23

Your review helps us continue providing quality service and assists future students in choosing Green Light Drivers.

Thank you for choosing Green Light Drivers Ed & DUI School LLC.

Sincerely,

Admin
Green Light Drivers Ed & DUI School LLC`,
  },
};

export function renderEmailTemplate(template, variables) {
  const replacePlaceholders = (text) =>
    Object.entries(variables).reduce(
      (result, [key, value]) =>
        result.replaceAll(`{{${key}}}`, value || "Not available"),
      text
    );

  return {
    subject: replacePlaceholders(template.subject),
    body: replacePlaceholders(template.body),
  };
}
