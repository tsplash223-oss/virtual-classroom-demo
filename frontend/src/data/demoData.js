export const courseOptions = [
  "Defensive Driving",
  "DUI Class",
  "DUI Risk Class",
  "Teen Driver Education",
  "30 Hours Joshua's Law",
  "Management Training",
];

export const languageOptions = [
  "English",
  "Spanish",
  "French",
  "Arabic",
  "Portuguese",
  "Yoruba",
  "Hindi",
  "Chinese",
  "Russian",
  "Korean",
  "Tagalog",
  "Vietnamese",
  "Igbo",
  "Hausa",
  "German",
  "Dutch",
  "Italian",
  "Greek",
  "Twi",
  "Polish",
  "Japanese",
  "Punjabi",
  "Swahili",
  "Malayalam",
  "Hmong",
];

export const sampleStudents = [
  {
    id: 1,
    firstName: "Maria",
    lastName: "Garcia",
    email: "maria.garcia@example.com",
    phone: "(404) 555-0187",
    language: "Spanish",
    course: "Defensive Driving",
    username: "mgarcia101",
    password: "GLD123456",
    status: "Active",
  },
];

export const sampleClasses = [
  {
    id: 1,
    className: "Defensive Driving Session",
    courseType: "Defensive Driving",
    instructor: "Assigned Instructor",
    date: "2026-06-24",
    time: "10:00",
    language: "English",
    videoProvider: "jitsi",
    roomName: "greenlight-defensive-driving-20260624-class-1",
    meetingLink: "",
    joinMode: "embedded",
    joinOpenTime: "2026-06-24T09:30:00",
    status: "Scheduled",
  },
];

export const sampleAssignments = [
  {
    id: 1,
    studentId: 1,
    classId: 1,
    studentName: "Maria Garcia",
    className: "Defensive Driving Session",
    course: "Defensive Driving",
    status: "Not Started",
    completionDate: null,
  },
];
