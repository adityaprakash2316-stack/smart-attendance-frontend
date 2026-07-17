// src/lib/api.ts

const LAN_IP = import.meta.env.VITE_API_IP   || "localhost";
const PORT   = import.meta.env.VITE_API_PORT  || "8081";

// Your PC's WiFi IP — update this if your IP changes
// Current IP: 10.27.198.126 (from ipconfig)
const PC_LOCAL_IP = "10.27.198.126";

function resolveApiBase(): string {
  // 1. Full base override from env (production deploy)
  const envBase = import.meta.env.VITE_API_BASE;
  if (envBase) return envBase;

  // 2. Running as Capacitor native Android app
  if (
    typeof window !== "undefined" &&
    (window as any).Capacitor?.isNativePlatform?.()
  ) {
    return `http://${PC_LOCAL_IP}:${PORT}`;
  }

  // 3. Browser — use hostname-based resolution (works for dev + LAN access)
  const hostname = typeof window !== "undefined"
    ? window.location.hostname
    : "localhost";

  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  if (!isLocal) return `http://${hostname}:${PORT}`;

  // 4. Local dev — use VITE_API_IP if set, otherwise localhost
  return `http://${LAN_IP}:${PORT}`;
}

const API_BASE = resolveApiBase();
export const getApiBase = () => API_BASE;

function getToken() {
  return localStorage.getItem("token");
}

// ── Shared headers helper ─────────────────────────────────────────────────────
// Single place for headers that every fetch (including raw fetch calls like
// exportAttendanceExcel and uploadTimetableCSV) must send.
// Previously only apiFetch included ngrok-skip-browser-warning, so any raw
// fetch call hit ngrok's interstitial page and got back HTML instead of the
// real response — causing CORS errors and "Export failed".
function getCommonHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getToken();
  return {
    "ngrok-skip-browser-warning": "true",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function apiFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...getCommonHeaders(),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) return res.json();
  return res.text();
}
export { apiFetch };

// ── AUTH ──────────────────────────────────────────────────────────────────────

export async function loginTeacher(data: { email: string; password: string }) {
  const res = await apiFetch("/teachers/login", { method: "POST", body: JSON.stringify(data) });
  if (res?.token)            localStorage.setItem("token", res.token);
  else if (res?.accessToken) localStorage.setItem("token", res.accessToken);
  localStorage.setItem("role", "teacher");
  localStorage.setItem("teacher", JSON.stringify(res));
  return res;
}

export async function loginStudent(data: { email: string; password: string }) {
  const res = await apiFetch("/students/login", { method: "POST", body: JSON.stringify(data) });
  if (res?.token)            localStorage.setItem("token", res.token);
  else if (res?.accessToken) localStorage.setItem("token", res.accessToken);
  localStorage.setItem("role", "student");
  localStorage.setItem("student", JSON.stringify(res));
  return res;
}

export async function loginAdmin(data: { email: string; password: string }) {
  const res = await apiFetch("/admin/login", { method: "POST", body: JSON.stringify(data) });
  if (res?.token)            localStorage.setItem("token", res.token);
  else if (res?.accessToken) localStorage.setItem("token", res.accessToken);
  localStorage.setItem("role", "admin");
  localStorage.setItem("teacher", JSON.stringify(res));
  return res;
}

export async function registerAdmin(data: {
  name: string;
  email: string;
  password: string;
  adminCode?: string;
  department?: string;
}) {
  return apiFetch("/admin/register", { method: "POST", body: JSON.stringify(data) });
}

// ── REGISTER ──────────────────────────────────────────────────────────────────

export async function registerStudent(data: unknown) {
  return apiFetch("/students/register", { method: "POST", body: JSON.stringify(data) });
}

export async function registerTeacher(data: unknown) {
  return apiFetch("/teachers/register", { method: "POST", body: JSON.stringify(data) });
}

// ── EXISTENCE CHECKS ──────────────────────────────────────────────────────────

export async function studentCodeExists(code: string): Promise<boolean> {
  try {
    const res = await apiFetch(`/students/exists?code=${encodeURIComponent(code)}`);
    return res?.exists ?? false;
  } catch { return false; }
}

export async function teacherCodeExists(code: string): Promise<boolean> {
  try {
    const res = await apiFetch(`/teachers/exists?code=${encodeURIComponent(code)}`);
    return res?.exists ?? false;
  } catch { return false; }
}

// ── STUDENTS ──────────────────────────────────────────────────────────────────

export async function getAllStudents() {
  return apiFetch("/students");
}

export async function getStudentById(id: number) {
  return apiFetch(`/students/${id}`);
}

export async function findStudentByFingerprint(fingerprint: string) {
  try { return await apiFetch(`/students/fingerprint/${encodeURIComponent(fingerprint)}`); }
  catch { return null; }
}

export async function bindStudentDevice(studentId: number, fingerprint: string) {
  return apiFetch(`/students/${studentId}/device`, {
    method: "PUT", body: JSON.stringify({ fingerprint }),
  });
}

// ── TEACHERS ──────────────────────────────────────────────────────────────────

export async function getAllTeachers() {
  return apiFetch("/teachers");
}

// ── SESSIONS ──────────────────────────────────────────────────────────────────

export async function createSession(data: unknown) {
  return apiFetch("/sessions", { method: "POST", body: JSON.stringify(data) });
}

export async function getActiveSessions(batch?: string) {
  const url = batch ? `/sessions/active?batch=${encodeURIComponent(batch)}` : "/sessions/active";
  return apiFetch(url);
}

export async function getSessionsByTeacher(teacherId: string) {
  return apiFetch(`/sessions/teacher/${teacherId}`);
}

export async function getAllSessions() {
  return apiFetch("/sessions");
}

export async function endSession(id: number) {
  return apiFetch(`/sessions/${id}/end`, { method: "PUT" });
}

export async function updateSession(id: number, data: unknown) {
  return apiFetch(`/sessions/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export async function deleteSession(id: number) {
  return apiFetch(`/sessions/${id}`, { method: "DELETE" });
}

export async function countAttendanceForSession(sessionId: string) {
  return apiFetch(`/attendance/count/${sessionId}`);
}

// ── ATTENDANCE ────────────────────────────────────────────────────────────────

export async function markAttendance(data: unknown) {
  return apiFetch("/attendance", { method: "POST", body: JSON.stringify(data) });
}

export async function getAllAttendance() {
  return apiFetch("/attendance");
}

export async function getAttendanceByStudent(studentId: number) {
  return apiFetch(`/attendance/student/${studentId}`);
}

export async function getAttendanceBySession(sessionId: number) {
  return apiFetch(`/attendance/session/${sessionId}`);
}

export async function fetchAttendanceAnalytics() {
  return apiFetch("/attendance/analytics");
}

// FIX: raw fetch now sends ngrok-skip-browser-warning + Authorization via
// getCommonHeaders(). Previously this call hit ngrok's interstitial HTML page
// (which returned 200 but was not a blob), causing "Export failed" every time.
export async function exportAttendanceExcel() {
  const res = await fetch(`${API_BASE}/attendance/export/excel`, {
    headers: getCommonHeaders(),
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
}

export async function getSpoofAlerts() {
  return apiFetch("/attendance/spoof-alerts");
}

export async function getSessionHistory() {
  return apiFetch("/attendance/session-history");
}

// ── TIMETABLE ─────────────────────────────────────────────────────────────────

export async function getTimetable(teacherId: string) {
  return apiFetch(`/timetable/teacher/${teacherId}`);
}

export async function getTimetableByBatch(batch: string) {
  return apiFetch(`/timetable/batch/${encodeURIComponent(batch)}`);
}

export async function insertTimetableEntries(entries: unknown[]) {
  return apiFetch("/timetable/bulk", { method: "POST", body: JSON.stringify(entries) });
}

// FIX: raw fetch now sends ngrok-skip-browser-warning + Authorization via
// getCommonHeaders(). Previously this upload also hit ngrok's interstitial.
export async function uploadTimetableCSV(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/timetable/upload`, {
    method: "POST",
    headers: getCommonHeaders(), // note: do NOT set Content-Type here — browser sets multipart boundary automatically
    body: formData,
  });
  if (!res.ok) throw new Error("Upload failed");
  return res.json();
}

export async function deleteTimetableEntry(id: number) {
  return apiFetch(`/timetable/${id}`, { method: "DELETE" });
}

export async function clearAllTimetable() {
  return apiFetch("/timetable/all", { method: "DELETE" });
}

// ── MESSAGES ──────────────────────────────────────────────────────────────────

export async function getMessages() {
  return apiFetch("/messages");
}

export async function getMessagesForStudent(studentId: number) {
  return apiFetch(`/messages/student/${studentId}`);
}

export async function sendMessage(data: unknown) {
  return apiFetch("/messages", { method: "POST", body: JSON.stringify(data) });
}

export async function markMessageRead(id: string) {
  return apiFetch(`/messages/${id}/read`, { method: "PUT" });
}

export async function deleteMessage(id: string) {
  return apiFetch(`/messages/${id}`, { method: "DELETE" });
}

// ── CORRECTIONS ───────────────────────────────────────────────────────────────

export async function submitCorrection(data: unknown) {
  return apiFetch("/corrections", { method: "POST", body: JSON.stringify(data) });
}

export async function getAllCorrections() {
  return apiFetch("/corrections");
}

export async function getPendingCorrections() {
  return apiFetch("/corrections/pending");
}

export async function approveCorrection(id: number, resolvedBy: string) {
  return apiFetch(`/corrections/${id}/approve`, {
    method: "PUT", body: JSON.stringify({ resolvedBy }),
  });
}

export async function rejectCorrection(id: number, resolvedBy: string) {
  return apiFetch(`/corrections/${id}/reject`, {
    method: "PUT", body: JSON.stringify({ resolvedBy }),
  });
}

// ── HOLIDAYS ──────────────────────────────────────────────────────────────────

export async function getHolidays() {
  return apiFetch("/holidays");
}

export async function addHoliday(data: unknown) {
  return apiFetch("/holidays", { method: "POST", body: JSON.stringify(data) });
}

export async function deleteHoliday(id: number) {
  return apiFetch(`/holidays/${id}`, { method: "DELETE" });
}

// ── QR ────────────────────────────────────────────────────────────────────────

export async function generateQr(sessionId: number) {
  return apiFetch(`/qr/generate/${sessionId}`, { method: "POST" });
}

export async function validateQrToken(token: string) {
  return apiFetch(`/qr/validate/${token}`);
}

// ── AUDIT LOGS ────────────────────────────────────────────────────────────────

export async function getAuditLogs() {
  return apiFetch("/audit-logs");
}

export async function getAuditLogsByStudent(studentId: number) {
  return apiFetch(`/audit-logs/student/${studentId}`);
}

// ── HEARTBEAT ─────────────────────────────────────────────────────────────────

export async function insertHeartbeat(data: {
  session_id:         string;
  student_id:         string;
  student_name:       string;
  latitude:           number;
  longitude:          number;
  network_type:       string;
  device_fingerprint: string;
  status:             string;
  local_ip?:          string;
}) {
  return apiFetch("/mesh/heartbeat", {
    method: "POST",
    body: JSON.stringify({
      sessionId:         data.session_id,
      studentId:         data.student_id,
      studentName:       data.student_name,
      latitude:          data.latitude,
      longitude:         data.longitude,
      networkType:       data.network_type,
      deviceFingerprint: data.device_fingerprint,
      localIp:           data.local_ip ?? "",
      status:            data.status,
    }),
  });
}

// ── NETWORK LOGS ──────────────────────────────────────────────────────────────

export async function getNetworkLogs() {
  return apiFetch("/network-logs");
}

// ── CONFIG ────────────────────────────────────────────────────────────────────

export async function getPublicConfig() {
  return apiFetch("/config/public");
}
// ── AI FRAUD INVESTIGATION AGENT ────────────────────────────────────────────
// Aggregates trust-signal breakdown, behavioral history, mesh/WiFi peer
// correlation with other students in the session, and audit trail into one
// evidence bundle, then asks Groq for a grounded verdict on a flagged
// check-in (see FraudInvestigationService.java on the backend).

export async function investigateFraud(attendanceId: number) {
  return apiFetch(`/api/ai/fraud/investigate/${attendanceId}`, { method: "POST" });
}

export async function getFraudInvestigation(attendanceId: number) {
  try {
    return await apiFetch(`/api/ai/fraud/investigation/${attendanceId}`);
  } catch {
    return null; // no investigation on file yet — not an error state for the UI
  }
}

export async function getAllFraudInvestigations() {
  try {
    return await apiFetch(`/api/ai/fraud/investigations`);
  } catch {
    return [];
  }
}