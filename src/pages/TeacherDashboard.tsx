// src/pages/TeacherDashboard.tsx
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio, StopCircle, Users, Shield, AlertTriangle,
  Download, RefreshCw, MessageSquare, QrCode,
  Clock, MapPin, Wifi, Zap, Activity, TrendingUp,
  CheckCircle2, BookOpen, BarChart3, Eye, Layers,
  Target, Award, Flame, Bell, Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import DashboardHeader from "@/components/DashboardHeader";
import LiveAttendanceCounter from "@/components/LiveAttendanceCounter";
import TeacherQrGenerator from "@/components/TeacherQrGenerator";
import TeacherMessaging from "@/components/TeacherMessaging";
import TeacherHeartbeatMonitor from "@/components/TeacherHeartbeatMonitor";
import SessionSummaryCard from "@/components/SessionSummaryCard";
import TimetablePanel from "@/components/TimetablePanel";
import AttendanceFilterPanel from "@/components/AttendanceFilterPanel";
import SecuritySettingsPanel from "@/components/ui/SecuritySettingsPanel";
import {
  createSession, endSession, getSessionsByTeacher,
  getAttendanceBySession, getSpoofAlerts, exportAttendanceExcel, getApiBase,
} from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { downloadBlob } from "@/lib/utils";
import { toast } from "sonner";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";

type ActiveTab = "session" | "attendance" | "analytics" | "alerts" | "messages" | "qr" | "timetable" | "security";

interface ActiveSession {
  id: number; subject: string; classroom: string; batch: string;
  radiusMeters: number; wifiLocked: boolean; wifiName: string;
  active: boolean; startTime: string;
}
interface AttendanceRecord {
  id: number; studentName: string; trustScore: number;
  finalStatus: string; wifiPeers: number; meshPeers: number;
  onWifi: boolean; verified: boolean;
}
interface SpoofAlert {
  id: number; studentName: string; trustScore: number;
  reason: string; date: string; subject: string;
}

// ── Custom components ──────────────────────────────────────────────────────────

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-900 text-white text-xs rounded-xl px-4 py-2.5 shadow-2xl border border-gray-700">
      <p className="font-bold mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }}>{p.name}: <span className="font-bold">{p.value}</span></p>
      ))}
    </div>
  );
};

const PRESENCE_COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444"];

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
    {children}
  </div>
);

const inputCls = "w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-gray-50 hover:bg-white transition-colors";

// ── Helper: resolve the teacherId to use for timetable/session API calls ───────
// Priority: teacher_code > teacherCode > id (numeric fallback)
// This must match whatever is stored in timetable.teacher_id in the DB.
function resolveTeacherId(profile: any, storedTeacher: any): string {
  return String(
    profile?.teacherCode     ??
    profile?.teacher_code    ??
    storedTeacher?.teacherCode  ??
    storedTeacher?.teacher_code ??
    profile?.id              ??
    storedTeacher?.id        ??
    ""
  );
}

export default function TeacherDashboard() {
  const { profile } = useAuth();
  const storedTeacher = JSON.parse(localStorage.getItem("teacher") || "{}");
  const token = localStorage.getItem("token");

  // ── FIX: use teacher_code (e.g. "T101") not numeric id (e.g. "1") ──────────
  // teacher_code is what gets stored in timetable.teacher_id and session.teacher_id
  const teacherId   = resolveTeacherId(profile, storedTeacher);
  const teacherName = String(profile?.name ?? storedTeacher?.name ?? "Teacher");

  // Debug log — remove after confirming timetable loads correctly
  console.debug("[TeacherDashboard] resolved teacherId =", teacherId, { profile, storedTeacher });

  const authHeaders: Record<string, string> = token
    ? { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" }
    : { "Content-Type": "application/json" };

  const [activeTab,     setActiveTab]     = useState<ActiveTab>("session");
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [attendance,    setAttendance]    = useState<AttendanceRecord[]>([]);
  const [spoofAlerts,   setSpoofAlerts]   = useState<SpoofAlert[]>([]);
  const [pastSessions,  setPastSessions]  = useState<ActiveSession[]>([]);
  const [sessionTimer,  setSessionTimer]  = useState(0);

  const [subject,    setSubject]    = useState("");
  const [classroom,  setClassroom]  = useState("");
  const [batch,      setBatch]      = useState("");
  const [radius,     setRadius]     = useState(100);
  const [wifiLocked, setWifiLocked] = useState(false);
  const [wifiName,   setWifiName]   = useState("");
  const [creating,   setCreating]   = useState(false);
  const [ending,     setEnding]     = useState(false);

  // Session elapsed timer
  useEffect(() => {
    if (!activeSession?.startTime) return;
    const tick = () => {
      const diff = Math.floor((Date.now() - new Date(activeSession.startTime).getTime()) / 1000);
      setSessionTimer(diff > 0 ? diff : 0);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeSession?.startTime]);

  const formatDuration = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m ${sec.toString().padStart(2, "0")}s`;
  };

  const fetchActiveSession = useCallback(async () => {
  if (!teacherId) return;
  try {
    const res = await fetch(`${getApiBase()}/sessions/active`, { headers: authHeaders });
    if (!res.ok) return;
    const data = await res.json();
    const arr = Array.isArray(data) ? data : [];
    const mine = arr.find((s: any) =>
      String(s.teacherId) === String(teacherId) ||
      String(s.teacher_id) === String(teacherId)
    );
    setActiveSession(mine ?? null);
  } catch { }
}, [teacherId, token]);

  const fetchPastSessions = useCallback(async () => {
    if (!teacherId) return;
    try {
      const res = await fetch(`${getApiBase()}/sessions/teacher/${teacherId}`, { headers: authHeaders });
      if (!res.ok) return;
      const data = await res.json();
      setPastSessions(Array.isArray(data) ? data.filter((s: any) => !s.active) : []);
    } catch { }
  }, [teacherId, token]);

  const fetchAttendance = useCallback(async () => {
    if (!activeSession) return;
    try {
      const res = await fetch(`${getApiBase()}/attendance/session/${activeSession.id}`, { headers: authHeaders });
      if (!res.ok) return;
      const data = await res.json();
      setAttendance(Array.isArray(data) ? data : []);
    } catch { }
  }, [activeSession, token]);

  const fetchSpoofAlerts = useCallback(async () => {
    try {
      const data = await getSpoofAlerts();
      setSpoofAlerts(Array.isArray(data) ? data : []);
    } catch { }
  }, []);

  useEffect(() => {
    fetchActiveSession(); fetchPastSessions(); fetchSpoofAlerts();
  }, [teacherId]);

  useEffect(() => {
    if (!activeSession) return;
    fetchAttendance();
    const id = setInterval(fetchAttendance, 10_000);
    return () => clearInterval(id);
  }, [activeSession]);

  const handleCreateSession = async () => {
    if (!subject || !classroom || !batch) { toast.error("Fill all required fields"); return; }
    setCreating(true);
    try {
      const created = await createSession({
        teacherId, subject, classroom,
        batch: batch.toUpperCase().trim(),
        radiusMeters: radius,
        wifiLocked,
        wifiName: wifiLocked ? wifiName : "",
        latitude: 0, longitude: 0,
      });
      setActiveSession(created);
      toast.success(`Session started — ${subject}`);
      setSubject(""); setClassroom(""); setBatch("");
    } catch (e: any) { toast.error(e.message || "Failed to start session"); }
    finally { setCreating(false); }
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    setEnding(true);
    try {
      await endSession(activeSession.id);
      setActiveSession(null); setAttendance([]);
      fetchPastSessions();
      toast.success("Session ended");
    } catch { toast.error("Failed to end session"); }
    finally { setEnding(false); }
  };

  const handleExport = async () => {
    try {
      const blob = await exportAttendanceExcel();
      downloadBlob(blob, `attendance-${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success("Excel exported");
    } catch { toast.error("Export failed"); }
  };

  const handleTimetableSessionStarted = (session: any) => {
    setActiveSession(session);
    setActiveTab("session");
    toast.success(`Session started from timetable — ${session.subject}`);
  };

  // ── Derived stats ─────────────────────────────────────────────────────────
  const present  = attendance.filter(a => ["FINAL_PRESENT", "TEMP_PRESENT", "PRESENT"].includes(a.finalStatus)).length;
  const flagged  = attendance.filter(a => a.finalStatus === "FLAGGED").length;
  const absent   = attendance.filter(a => a.finalStatus === "ABSENT").length;
  const total    = attendance.length;
  const pct      = total > 0 ? Math.round((present / total) * 100) : 0;
  const avgTrust = total > 0 ? Math.round(attendance.reduce((s, a) => s + (a.trustScore || 0), 0) / total) : 0;
  const onWifi   = attendance.filter(a => a.onWifi).length;

  const pieData = [
    { name: "Present",  value: present },
    { name: "Temp",     value: attendance.filter(a => a.finalStatus === "TEMP_PRESENT").length },
    { name: "Flagged",  value: flagged },
    { name: "Absent",   value: absent },
  ].filter(d => d.value > 0);

  const trustBuckets = [
    { range: "90-100", count: attendance.filter(a => a.trustScore >= 90).length },
    { range: "75-89",  count: attendance.filter(a => a.trustScore >= 75 && a.trustScore < 90).length },
    { range: "50-74",  count: attendance.filter(a => a.trustScore >= 50 && a.trustScore < 75).length },
    { range: "<50",    count: attendance.filter(a => a.trustScore < 50).length },
  ];

  const tabs = [
    { v: "session"    as const, icon: <Radio size={14} />,         label: "Session",    badge: activeSession ? "Live" : null },
    { v: "attendance" as const, icon: <Users size={14} />,         label: "Attendance", badge: total > 0 ? String(total) : null },
    { v: "analytics"  as const, icon: <BarChart3 size={14} />,     label: "Analytics",  badge: null },
    { v: "timetable"  as const, icon: <Calendar size={14} />,      label: "Timetable",  badge: null },
    { v: "alerts"     as const, icon: <AlertTriangle size={14} />, label: "Alerts",     badge: spoofAlerts.length > 0 ? String(spoofAlerts.length) : null },
    { v: "messages"   as const, icon: <MessageSquare size={14} />, label: "Messages",   badge: null },
    { v: "qr"         as const, icon: <QrCode size={14} />,        label: "QR Code",    badge: null },
    { v: "security" as const, icon: <Shield size={14} />, label: "Security", badge: null },
  ];

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <DashboardHeader role="teacher" name={teacherName} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ── COMMAND HEADER ── */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-6 shadow-2xl"
        >
          <div className="absolute inset-0 opacity-[0.04]"
            style={{ backgroundImage: "linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)", backgroundSize: "32px 32px" }} />
          <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-blue-500 opacity-10 blur-3xl -translate-y-1/2 translate-x-1/4 pointer-events-none" />

          <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-2.5 h-2.5 rounded-full ${activeSession ? "bg-emerald-400 animate-pulse" : "bg-gray-500"}`} />
                <span className="text-xs font-semibold text-white/50 uppercase tracking-widest">
                  {activeSession ? "Session Active" : "No Active Session"}
                </span>
              </div>
              <h1 className="text-3xl font-black tracking-tight">
                {activeSession ? activeSession.subject : `Welcome, ${teacherName.split(" ")[0]}`}
              </h1>
              {activeSession && (
                <p className="text-white/50 text-sm mt-1">
                  {activeSession.classroom} · Batch {activeSession.batch} · {activeSession.radiusMeters}m radius
                </p>
              )}
            </div>

            <div className="grid grid-cols-4 gap-3">
              {[
                { label: "Students",  value: total,          icon: <Users size={14} />,        color: "text-blue-400"    },
                { label: "Present",   value: present,        icon: <CheckCircle2 size={14} />, color: "text-emerald-400" },
                { label: "Flagged",   value: flagged,        icon: <AlertTriangle size={14} />,color: "text-amber-400"   },
                { label: "Trust Avg", value: `${avgTrust}%`, icon: <Shield size={14} />,       color: "text-purple-400"  },
              ].map(s => (
                <div key={s.label} className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3 text-center border border-white/10">
                  <div className={`flex items-center justify-center mb-1 ${s.color}`}>{s.icon}</div>
                  <p className="text-lg font-black">{s.value}</p>
                  <p className="text-[10px] text-white/40 uppercase tracking-wider">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {activeSession && (
            <div className="relative mt-5 flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-white/60 whitespace-nowrap">
                <Clock size={13} />
                <span className="font-mono font-bold text-white">{formatDuration(sessionTimer)}</span>
                <span className="text-white/30">elapsed</span>
              </div>
              <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  animate={{ width: `${Math.min((sessionTimer / 3600) * 100, 100)}%` }}
                  className="h-full bg-gradient-to-r from-blue-400 to-emerald-400 rounded-full"
                />
              </div>
              <div className="flex items-center gap-2 text-sm text-white/60 whitespace-nowrap">
                <Wifi size={13} className={onWifi > 0 ? "text-emerald-400" : "text-gray-500"} />
                <span>{onWifi} on WiFi</span>
              </div>
            </div>
          )}
        </motion.div>

        {/* ── QUICK METRIC CARDS ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {
              label: "Attendance Rate", value: `${pct}%`, sub: `${present}/${total} present`,
              icon: <TrendingUp size={18} />,
              gradient: pct >= 75 ? "from-emerald-500 to-teal-600" : "from-orange-500 to-red-500",
            },
            {
              label: "Avg Trust Score", value: `${avgTrust}%`, sub: "confidence level",
              icon: <Shield size={18} />,
              gradient: "from-blue-500 to-indigo-600",
            },
            {
              label: "Spoof Alerts", value: spoofAlerts.length, sub: spoofAlerts.length === 0 ? "All clear ✓" : "Review needed",
              icon: <Flame size={18} />,
              gradient: spoofAlerts.length > 0 ? "from-red-500 to-rose-600" : "from-gray-400 to-gray-500",
            },
            {
              label: "Past Sessions", value: pastSessions.length, sub: "total conducted",
              icon: <Layers size={18} />,
              gradient: "from-purple-500 to-violet-600",
            },
          ].map((c, i) => (
            <motion.div
              key={c.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center gap-4"
            >
              <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${c.gradient} flex items-center justify-center text-white shadow-md flex-shrink-0`}>
                {c.icon}
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-gray-800">{c.value}</p>
                <p className="text-xs text-gray-400 truncate">{c.sub}</p>
                <p className="text-[11px] font-semibold text-gray-500 mt-0.5 uppercase tracking-wider">{c.label}</p>
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── TAB NAV ── */}
        <div className="flex gap-1 bg-white border border-gray-200 rounded-2xl p-1.5 shadow-sm overflow-x-auto">
          {tabs.map(({ v, icon, label, badge }) => (
            <button
              key={v}
              onClick={() => setActiveTab(v)}
              className={`relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === v
                  ? "bg-slate-900 text-white shadow-md"
                  : "text-gray-500 hover:text-gray-800 hover:bg-gray-50"
              }`}
            >
              {icon} {label}
              {badge && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  activeTab === v ? "bg-white/20 text-white" : "bg-blue-100 text-blue-700"
                }`}>
                  {badge === "Live" ? "● Live" : badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">

          {/* ══ SESSION TAB ══ */}
          {activeTab === "session" && (
            <motion.div key="session"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="grid lg:grid-cols-5 gap-6"
            >
              <div className="lg:col-span-3 space-y-4">
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                  {activeSession ? (
                    <div className="space-y-5">
                      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-5">
                        <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                        <div className="relative">
                          <div className="flex items-center gap-2 mb-3">
                            <span className="relative flex h-3 w-3">
                              <span className="animate-ping absolute h-full w-full rounded-full bg-white opacity-60" />
                              <span className="relative h-3 w-3 rounded-full bg-white" />
                            </span>
                            <span className="text-xs font-bold uppercase tracking-widest text-white/70">Live Session</span>
                          </div>
                          <h3 className="text-2xl font-black">{activeSession.subject}</h3>
                          <div className="flex flex-wrap gap-3 mt-3 text-sm text-white/80">
                            <span className="flex items-center gap-1.5 bg-white/20 rounded-lg px-3 py-1">
                              <MapPin size={12} /> {activeSession.classroom}
                            </span>
                            <span className="flex items-center gap-1.5 bg-white/20 rounded-lg px-3 py-1">
                              <Users size={12} /> Batch {activeSession.batch}
                            </span>
                            <span className="flex items-center gap-1.5 bg-white/20 rounded-lg px-3 py-1">
                              <Target size={12} /> {activeSession.radiusMeters}m radius
                            </span>
                            {activeSession.wifiLocked && (
                              <span className="flex items-center gap-1.5 bg-white/20 rounded-lg px-3 py-1">
                                <Wifi size={12} /> {activeSession.wifiName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 bg-gray-50 border border-gray-200 rounded-xl px-5 py-4">
                        <div className="flex-1">
                          <LiveAttendanceCounter sessionId={String(activeSession.id)} isActive />
                        </div>
                        <button
                          onClick={handleEndSession} disabled={ending}
                          className="flex items-center gap-2 bg-red-500 hover:bg-red-600 active:scale-95 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition-all shadow-md"
                        >
                          <StopCircle size={15} />
                          {ending ? "Ending..." : "End Session"}
                        </button>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between text-sm font-semibold text-gray-700">
                          <span>Live Attendance</span>
                          <span className="text-emerald-600">{pct}%</span>
                        </div>
                        <div className="h-3 bg-gray-100 rounded-full overflow-hidden flex">
                          <motion.div animate={{ width: `${(present / Math.max(total, 1)) * 100}%` }}
                            className="h-full bg-emerald-500 rounded-full" />
                          <motion.div animate={{ width: `${(flagged / Math.max(total, 1)) * 100}%` }}
                            className="h-full bg-amber-400" />
                        </div>
                        <div className="flex gap-4 text-xs text-gray-400">
                          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> {present} present</span>
                          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> {flagged} flagged</span>
                          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-gray-200 inline-block" /> {absent} absent</span>
                        </div>
                      </div>

                      <TeacherHeartbeatMonitor sessionId={activeSession.id} />
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                          <Radio size={20} className="text-blue-600" />
                        </div>
                        <div>
                          <h2 className="font-bold text-gray-800">Start New Session</h2>
                          <p className="text-xs text-gray-400">Configure and launch attendance tracking</p>
                        </div>
                      </div>

                      <Field label="Subject *">
                        <input value={subject} onChange={e => setSubject(e.target.value)}
                          placeholder="e.g. Data Structures" className={inputCls} />
                      </Field>

                      <div className="grid grid-cols-2 gap-4">
                        <Field label="Classroom *">
                          <input value={classroom} onChange={e => setClassroom(e.target.value)}
                            placeholder="Room 301" className={inputCls} />
                        </Field>
                        <Field label="Batch *">
                          <input value={batch} onChange={e => setBatch(e.target.value)}
                            placeholder="CS-A" className={inputCls} />
                        </Field>
                      </div>

                      <Field label={`Geofence Radius: ${radius}m`}>
                        <div className="flex items-center gap-3">
                          <input type="range" min={30} max={500} step={10} value={radius}
                            onChange={e => setRadius(Number(e.target.value))}
                            className="flex-1 accent-blue-600 h-2" />
                          <span className="text-sm font-bold text-blue-600 w-14 text-right">{radius}m</span>
                        </div>
                        <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                          <span>30m (tight)</span><span>500m (open)</span>
                        </div>
                      </Field>

                      <div className="flex items-center gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
                        <input type="checkbox" id="wifiLocked" checked={wifiLocked}
                          onChange={e => setWifiLocked(e.target.checked)}
                          className="w-4 h-4 accent-blue-600" />
                        <label htmlFor="wifiLocked" className="text-sm font-semibold text-blue-800 cursor-pointer flex items-center gap-2">
                          <Wifi size={14} /> Require College WiFi
                        </label>
                      </div>

                      {wifiLocked && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
                          <Field label="WiFi SSID">
                            <input value={wifiName} onChange={e => setWifiName(e.target.value)}
                              placeholder="e.g. College_Network" className={inputCls} />
                          </Field>
                        </motion.div>
                      )}

                      <button
                        onClick={handleCreateSession} disabled={creating}
                        className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-lg hover:shadow-xl active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {creating ? (
                          <><span className="animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4" /> Starting…</>
                        ) : (
                          <><Zap size={16} /> Launch Session</>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 h-full">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-bold text-gray-800 flex items-center gap-2">
                      <Clock size={16} className="text-gray-400" /> Past Sessions
                    </h2>
                    <button onClick={fetchPastSessions}
                      className="text-xs text-gray-400 hover:text-blue-600 flex items-center gap-1 transition-colors">
                      <RefreshCw size={12} /> Refresh
                    </button>
                  </div>
                  {pastSessions.length === 0 ? (
                    <div className="text-center py-12 text-gray-300">
                      <Layers size={36} className="mx-auto mb-3 opacity-40" />
                      <p className="text-sm">No past sessions yet</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                      {pastSessions.slice(0, 12).map((s, i) => (
                        <motion.div key={s.id}
                          initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.04 }}>
                          <SessionSummaryCard
                            subject={s.subject} classroom={s.classroom}
                            batch={s.batch} present={0} total={0}
                            startTime={s.startTime} wifiLocked={s.wifiLocked} />
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ══ ATTENDANCE TAB ══ */}
          {activeTab === "attendance" && (
            <motion.div key="attendance"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-800 text-lg">
                  {activeSession ? `Attendance · ${activeSession.subject}` : "Attendance Records"}
                </h2>
              </div>
              <AttendanceFilterPanel
                token={token || ""}
                defaultSubject={activeSession?.subject}
                defaultBatch={activeSession?.batch}
                defaultClassroom={activeSession?.classroom}
              />
            </motion.div>
          )}

          {/* ══ ANALYTICS TAB ══ */}
          {activeTab === "analytics" && (
            <motion.div key="analytics"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="space-y-5"
            >
              <div className="grid md:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                  <h3 className="font-bold text-gray-800 flex items-center gap-2 mb-5">
                    <BarChart3 size={16} className="text-blue-600" /> Trust Score Distribution
                  </h3>
                  {total === 0 ? (
                    <div className="text-center py-12 text-gray-300">
                      <BarChart3 size={32} className="mx-auto mb-2 opacity-30" /><p className="text-sm">No data yet</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={trustBuckets} barSize={36}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                        <XAxis dataKey="range" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="count" name="Students" radius={[6, 6, 0, 0]}>
                          {trustBuckets.map((_, i) => (
                            <Cell key={i} fill={["#10b981", "#3b82f6", "#f59e0b", "#ef4444"][i]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                  <h3 className="font-bold text-gray-800 flex items-center gap-2 mb-5">
                    <Activity size={16} className="text-purple-600" /> Presence Breakdown
                  </h3>
                  {pieData.length === 0 ? (
                    <div className="text-center py-12 text-gray-300">
                      <Activity size={32} className="mx-auto mb-2 opacity-30" /><p className="text-sm">No data yet</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={90}
                          paddingAngle={3} dataKey="value">
                          {pieData.map((_, i) => (
                            <Cell key={i} fill={PRESENCE_COLORS[i % PRESENCE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                <h3 className="font-bold text-gray-800 flex items-center gap-2 mb-5">
                  <TrendingUp size={16} className="text-emerald-600" /> Session History ({pastSessions.length} sessions)
                </h3>
                {pastSessions.length === 0 ? (
                  <div className="text-center py-12 text-gray-300">
                    <TrendingUp size={32} className="mx-auto mb-2 opacity-30" /><p className="text-sm">No past sessions</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={pastSessions.slice(-10).map((s, i) => ({
                      name: s.subject?.slice(0, 8) || `S${i + 1}`,
                      sessions: i + 1,
                    }))}>
                      <defs>
                        <linearGradient id="sessionGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#3b82f6"
                        strokeWidth={2.5} fill="url(#sessionGrad)"
                        dot={{ fill: "#3b82f6", r: 4, strokeWidth: 2, stroke: "#fff" }} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}

                <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-gray-100">
                  {[
                    { label: "Total Sessions",  value: pastSessions.length,                                    icon: <Layers size={14} className="text-blue-500" />   },
                    { label: "Unique Subjects",  value: [...new Set(pastSessions.map(s => s.subject))].length, icon: <BookOpen size={14} className="text-purple-500" /> },
                    { label: "Unique Batches",   value: [...new Set(pastSessions.map(s => s.batch))].length,   icon: <Users size={14} className="text-emerald-500" />  },
                  ].map(s => (
                    <div key={s.label} className="text-center">
                      <div className="flex justify-center mb-1">{s.icon}</div>
                      <p className="text-2xl font-black text-gray-800">{s.value}</p>
                      <p className="text-xs text-gray-400">{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ══ TIMETABLE TAB ══ */}
          {activeTab === "timetable" && (
            <motion.div key="timetable"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
            >
              <TimetablePanel
                teacherId={teacherId}
                token={token || ""}
                onSessionStarted={handleTimetableSessionStarted}
              />
            </motion.div>
          )}

          {/* ══ ALERTS TAB ══ */}
          {activeTab === "alerts" && (
            <motion.div key="alerts"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-800 flex items-center gap-2 text-lg">
                  <AlertTriangle size={18} className="text-amber-500" /> Spoof Alerts
                  {spoofAlerts.length > 0 && (
                    <span className="text-xs font-bold px-2.5 py-1 bg-red-100 text-red-600 rounded-full">
                      {spoofAlerts.length} flagged
                    </span>
                  )}
                </h2>
                <button onClick={fetchSpoofAlerts}
                  className="text-xs text-gray-400 hover:text-blue-600 flex items-center gap-1 transition-colors">
                  <RefreshCw size={12} /> Refresh
                </button>
              </div>

              {spoofAlerts.length === 0 ? (
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  className="flex flex-col items-center justify-center py-16 bg-emerald-50 border border-emerald-200 rounded-2xl"
                >
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 flex items-center justify-center mb-4">
                    <Shield size={28} className="text-emerald-500" />
                  </div>
                  <p className="font-bold text-emerald-700 text-lg">All Clear</p>
                  <p className="text-sm text-emerald-500 mt-1">No suspicious activity detected</p>
                </motion.div>
              ) : (
                <div className="space-y-3">
                  {spoofAlerts.map((alert, i) => (
                    <motion.div key={alert.id}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-start gap-4 bg-red-50 border border-red-200 rounded-xl p-4"
                    >
                      <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
                        <AlertTriangle size={18} className="text-red-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-bold text-sm text-gray-800">{alert.studentName}</p>
                          <span className="text-xs font-bold px-2.5 py-1 bg-red-100 text-red-600 rounded-full flex-shrink-0">
                            {alert.trustScore}% trust
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">{alert.subject} · {alert.date}</p>
                        <div className="mt-2 bg-red-100 rounded-lg px-3 py-2">
                          <p className="text-xs text-red-700 font-medium">{alert.reason}</p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ══ MESSAGES TAB ══ */}
          {activeTab === "messages" && (
            <motion.div key="messages"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
            >
              <h2 className="font-bold text-gray-800 flex items-center gap-2 mb-5 text-lg">
                <MessageSquare size={18} className="text-blue-600" /> Messaging
              </h2>
              <TeacherMessaging />
            </motion.div>
          )}

          {/* ══ QR TAB ══ */}
          {activeTab === "qr" && (
            <motion.div key="qr"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
            >
              <h2 className="font-bold text-gray-800 flex items-center gap-2 mb-5 text-lg">
                <QrCode size={18} className="text-indigo-600" /> QR Code Generator
              </h2>
              {!activeSession ? (
                <div className="flex flex-col items-center justify-center py-20 text-gray-300">
                  <div className="w-20 h-20 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                    <QrCode size={36} className="opacity-30" />
                  </div>
                  <p className="text-sm font-medium text-gray-400">Start a session to generate a QR code</p>
                  <button onClick={() => setActiveTab("session")}
                    className="mt-4 text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                    <Radio size={12} /> Go to Session tab
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3 text-sm text-indigo-700">
                    <CheckCircle2 size={15} className="flex-shrink-0" />
                    QR active for <strong>{activeSession.subject}</strong> · Batch {activeSession.batch}
                  </div>
                  <TeacherQrGenerator sessionId={activeSession.id} />
                </div>
              )}
            </motion.div>
          )}

          {/* ══ SECURITY SETTINGS TAB ══ */}
          {activeTab === "security" && (
            <motion.div
              key="security"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 min-h-[600px]"
            >
              <SecuritySettingsPanel />
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}