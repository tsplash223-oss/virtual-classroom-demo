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
    firstName: "Alex",
    lastName: "Johnson",
    email: "demo.student@example.com",
    phone: "(555) 010-1000",
    language: "Spanish",
    course: "Defensive Driving",
    username: "demo-student",
    password: "demo123",
    status: "Active",
  },
  {
    id: 2,
    firstName: "Maria",
    lastName: "Lopez",
    email: "demo.student@example.com",
    phone: "(555) 010-1001",
    language: "English",
    course: "DUI Class",
    username: "maria-demo",
    password: "demo123",
    status: "Active",
  },
  {
    id: 3,
    firstName: "Jordan",
    lastName: "Smith",
    email: "demo.student@example.com",
    phone: "(555) 010-1002",
    language: "French",
    course: "Teen Driver Education",
    username: "jordan-demo",
    password: "demo123",
    status: "Active",
  },
];

const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
const demoDate = tomorrow.toISOString().slice(0, 10);

export const sampleClasses = [
  {
    id: 101,
    className: "Demo Defensive Driving Class",
    courseType: "Defensive Driving",
    instructor: "Maria Lopez",
    date: demoDate,
    time: "10:00",
    startTime: `${demoDate}T10:00:00`,
    endTime: `${demoDate}T11:30:00`,
    language: "English",
    status: "Scheduled",
    videoProvider: "jitsi",
    roomName: "greenlight-demo-defensive-driving",
    meetingLink: "https://meet.jit.si/greenlight-demo-defensive-driving",
    joinMode: "embedded",
    joinOpenTime: `${demoDate}T09:30:00`,
  },
];

export const sampleAssignments = [
  {
    id: 1001,
    studentId: 1,
    classId: 101,
    studentName: "Alex Johnson",
    className: "Demo Defensive Driving Class",
    course: "Defensive Driving",
    language: "Spanish",
    status: "In Progress",
    completionDate: null,
  },
];
