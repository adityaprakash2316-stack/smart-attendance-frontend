export type UserRole = "student" | "teacher" | "admin";

export interface Student {
  id: string;
  studentId: string;
  name: string;
  email: string;
  avatar?: string;
}

export interface Teacher {
  id: string;
  teacherId: string;
  name: string;
  email: string;
  department: string;
}

export interface Session {
  id: string;
  teacherId: string;
  subject: string;
  startTime: string;
  endTime?: string;
  radius: number;
  active: boolean;
  classroom: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  subject: string;
  date: string;
  checkInTime: string;
  duration: number; // minutes
  status: "present" | "late" | "absent";
  verified: boolean;
}

export const mockStudents: Student[] = [
  { id: "1", studentId: "21CS101", name: "Rahul Kumar", email: "rahul@email.com" },
  { id: "2", studentId: "21CS102", name: "Priya Sharma", email: "priya@email.com" },
  { id: "3", studentId: "21CS103", name: "Arjun Patel", email: "arjun@email.com" },
  { id: "4", studentId: "21CS104", name: "Sneha Reddy", email: "sneha@email.com" },
  { id: "5", studentId: "21CS105", name: "Vikram Singh", email: "vikram@email.com" },
  { id: "6", studentId: "21CS106", name: "Ananya Gupta", email: "ananya@email.com" },
];

export const mockSessions: Session[] = [
  { id: "S101", teacherId: "T101", subject: "Database Systems", startTime: "10:00 AM", radius: 50, active: true, classroom: "Room 301" },
  { id: "S102", teacherId: "T101", subject: "Data Structures", startTime: "2:00 PM", endTime: "3:00 PM", radius: 50, active: false, classroom: "Room 205" },
];

export const mockAttendance: AttendanceRecord[] = [
  { id: "A1", sessionId: "S101", studentId: "21CS101", studentName: "Rahul Kumar", subject: "Database Systems", date: "2026-03-14", checkInTime: "10:02 AM", duration: 48, status: "present", verified: true },
  { id: "A2", sessionId: "S101", studentId: "21CS102", studentName: "Priya Sharma", subject: "Database Systems", date: "2026-03-14", checkInTime: "10:05 AM", duration: 45, status: "present", verified: true },
  { id: "A3", sessionId: "S101", studentId: "21CS103", studentName: "Arjun Patel", subject: "Database Systems", date: "2026-03-14", checkInTime: "10:12 AM", duration: 38, status: "late", verified: true },
  { id: "A4", sessionId: "S101", studentId: "21CS104", studentName: "Sneha Reddy", subject: "Database Systems", date: "2026-03-14", checkInTime: "10:01 AM", duration: 49, status: "present", verified: false },
  { id: "A5", sessionId: "S102", studentId: "21CS101", studentName: "Rahul Kumar", subject: "Data Structures", date: "2026-03-13", checkInTime: "2:00 PM", duration: 55, status: "present", verified: true },
  { id: "A6", sessionId: "S102", studentId: "21CS105", studentName: "Vikram Singh", subject: "Data Structures", date: "2026-03-13", checkInTime: "2:15 PM", duration: 40, status: "late", verified: true },
];

export const weeklyStats = [
  { day: "Mon", present: 42, absent: 8 },
  { day: "Tue", present: 45, absent: 5 },
  { day: "Wed", present: 38, absent: 12 },
  { day: "Thu", present: 44, absent: 6 },
  { day: "Fri", present: 40, absent: 10 },
];
