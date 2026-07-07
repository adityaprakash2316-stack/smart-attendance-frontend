/**
 * StudentDashboard.tsx  —  COMBINED v8
 *
 * CHANGES from v7:
 * - Added useStudentVerification hook + VerificationPopup (Live Presence Verification)
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Wifi, Network, Radio,
  AlertTriangle, CheckCircle2, Loader2,
  BookOpen, Calendar, RefreshCw,
  MessageSquare, Bell, Download, Clock, QrCode,
  Activity, Star, KeyRound, User,
} from "lucide-react";
import DashboardHeader          from "@/components/DashboardHeader";
import FaceVerificationModal    from "@/components/FaceVerificationModal";
import FaceRegistrationModal    from "@/components/FaceRegistrationModal";
import NeuralCheckIn            from "@/components/NeuralCheckIn";
import GeofenceStatusBadge      from "@/components/GeofenceStatusBadge";
import AIChatWidget             from "@/components/AIChatWidget";
import StudentAttendanceView    from "@/components/StudentAttendanceView";
import StudentProfilePanel      from "@/components/StudentProfilePanel";
import VerificationPopup        from "@/components/VerificationPopup";          // ← NEW
import { useStudentVerification } from "@/hooks/useStudentVerification";         // ← NEW
import { useLocationHeartbeat } from "@/hooks/useLocationHeartbeat";
import { useGeolocation }       from "@/hooks/use-geolocation";
import { useNetworkInfo }       from "@/hooks/use-network-info";
import { useMeshNetwork }       from "@/hooks/use-mesh-network";
import { useAuth }              from "@/hooks/use-auth";
import { useValidationEngine }  from "@/hooks/use-validation-engine";
import { useTrustScore }        from "@/hooks/use-trust-scores";
import { useSessionWebSocket }  from "../hooks/useSessionWebSocket";
import { getApiBase }           from "@/lib/api";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from "recharts";
import { toast }           from "sonner";
import StudentQrScanner    from "@/components/StudentQrScanner";

// ── Types ──────────────────────────────────────────────────────────────────

type CheckInStage  = "idle" | "locating" | "verifying" | "face" | "scoring" | "submitting" | "done" | "failed";
type SessionStatus = "idle" | "temporary" | "final";
type ActiveTab     = "dashboard" | "messages" | "qr" | "profile";

interface ActiveSession {
  id:           number;
  subject:      string;
  classroom:    string;
  batch:        string;
  radiusMeters: number;
  wifiLocked:   boolean;
  wifiName:     string;
  wifiBssid:    string | null;
  latitude?:    number | null;
  longitude?:   number | null;
  active:       boolean;
  startTime?:   string;
}

interface AttendanceRecord {
  id:               number | string;
  date:             string;
  subject?:         string;
  classroom?:       string;
  sessionDuration?: number;
  trustScore?:      number;
  status?:          string;
  finalStatus?:     string;
}

interface SubjectSummary {
  subject:       string;
  totalSessions: number;
  presentCount:  number;
  percentage:    number;
}

interface TeacherMessage {
  id:        string;
  fromName:  string;
  fromRole:  string;
  broadcast: boolean;
  text:      string;
  timestamp: string;
  read:      boolean;
}

interface ScoreBreakdown {
  total:     number;
  gps:       number;
  wifi:      number;
  wifiPeers: number;
  mesh:      number;
  rssi:      number;
  face:      number;
  pattern:   number;
}

interface PendingCheckIn {
  trustScore:        number;
  breakdown:         ScoreBreakdown;
  position:          { latitude: number; longitude: number };
  net:               ReturnType<ReturnType<typeof useNetworkInfo>["detectNetwork"]> & {
    localIp?: string; averageRssi?: number;
  };
  meshResult:        { peersDetected: number; wifiPeersDetected: number };
  freshIp:           string;
  livenessChallenge: string;
}

// ── Tooltip ────────────────────────────────────────────────────────────────

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-900 text-white text-xs rounded-lg px-3 py-2 shadow-xl border border-gray-700">
      <p className="font-semibold">{label}</p>
      <p className="text-teal-400">{payload[0].value}% attendance</p>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════════════════════

const StudentDashboard = () => {
  const { profile } = useAuth();
  const token         = localStorage.getItem("token");
  const storedStudent = JSON.parse(localStorage.getItem("student") || "{}");

  const rawId        = storedStudent?.id   ?? (profile as any)?.id;
  const studentId    = Number.isFinite(Number(rawId)) ? Number(rawId) : 1;
  const studentName  = String((profile as any)?.name  || storedStudent?.name  || "Student");
  const studentBatch = String((profile as any)?.batch || storedStudent?.batch || "")
    .toUpperCase().trim().replace(/\s+/g, "");

  const authHeaders: Record<string, string> = {
    Authorization:  `Bearer ${token}`,
    "Content-Type": "application/json",
    "ngrok-skip-browser-warning": "true",
  };

  // ── Password security banner state ────────────────────────────────────────
  const [passwordChanged, setPasswordChanged] = useState<boolean>(
    localStorage.getItem("passwordChanged") === "true"
  );

  // ── Live Presence Verification hook ──────────────────────────────────────  // ← NEW
  const { activeVerification, dismiss } = useStudentVerification({             // ← NEW
    studentId,                                                                  // ← NEW
    batch: studentBatch,                                                        // ← NEW
  });                                                                           // ← NEW

  // ── State ────────────────────────────────────────────────────────────────

  const [attendanceHistory, setAttendanceHistory] = useState<AttendanceRecord[]>([]);
  const [subjectSummary,    setSubjectSummary]    = useState<SubjectSummary[]>([]);
  const [activeSession,     setActiveSession]     = useState<ActiveSession | null>(null);
  const [messages,          setMessages]          = useState<TeacherMessage[]>([]);
  const [unreadCount,       setUnreadCount]       = useState(0);
  const [activeTab,         setActiveTab]         = useState<ActiveTab>("dashboard");

  const [checkInStage,  setCheckInStage]  = useState<CheckInStage>("idle");
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>("idle");
  const [verifying,     setVerifying]     = useState(false);

  const [scoreBreakdown, setScoreBreakdown] = useState<ScoreBreakdown>({
    total: 0, gps: 0, wifi: 0, wifiPeers: 0, mesh: 0, rssi: 0, face: 0, pattern: 0,
  });

  const [geofenceElapsed,  setGeofenceElapsed]  = useState(0);
  const [geofenceRequired]                      = useState(5 * 60);
  const [entryTime,        setEntryTime]        = useState<string | null>(null);
  const [timeInSession,    setTimeInSession]    = useState(0);

  const [checkedInAttendanceId, setCheckedInAttendanceId] = useState<number | null>(null);
  const [wasPartiallyFlagged,   setWasPartiallyFlagged]   = useState(false);

  // Face modal state
  const [showFaceModal,    setShowFaceModal]    = useState(false);
  const [showFaceRegister, setShowFaceRegister] = useState(false);
  const [pendingCheckIn,   setPendingCheckIn]   = useState<PendingCheckIn | null>(null);

  // ── GPS out-of-zone countdown ────────────────────────────────────────────
  const [outSeconds, setOutSeconds] = useState(0);
  const outTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activeSessionRef = useRef<ActiveSession | null>(null);
  useEffect(() => { activeSessionRef.current = activeSession; }, [activeSession]);

  // ── Hooks ────────────────────────────────────────────────────────────────

  const { getPosition }                                          = useGeolocation();
  const { detectNetwork, refreshLocalIp, localIp, networkInfo } = useNetworkInfo();
  const { getMeshResult, startBroadcasting, stopBroadcasting,
          preRegisterForSession }                                = useMeshNetwork();
  const { runValidation }         = useValidationEngine();
  const { calculateInitialScore } = useTrustScore();

  const { notification, clearNotification, connected } =
    useSessionWebSocket(studentBatch || null);

  // ── GPS location heartbeat ────────────────────────────────────────────────
  const locationHeartbeat = useLocationHeartbeat({
    sessionId:  activeSession?.id ?? null,
    studentId,
    active:     sessionStatus === "temporary",
    token,
    intervalMs: 60_000,
    onFlagged: (_dist, reason) => {
      toast.error(`⚠️ GPS flagged: ${reason}. You have been marked absent.`);
      setSessionStatus("idle");
    },
  });

  useEffect(() => {
    if (locationHeartbeat.status === "out" || locationHeartbeat.status === "gps_off") {
      if (!outTimerRef.current) {
        outTimerRef.current = setInterval(() => setOutSeconds(s => s + 1), 1_000);
      }
    } else {
      if (outTimerRef.current) { clearInterval(outTimerRef.current); outTimerRef.current = null; }
      setOutSeconds(0);
    }
    return () => {
      if (outTimerRef.current) { clearInterval(outTimerRef.current); outTimerRef.current = null; }
    };
  }, [locationHeartbeat.status]);

  // ── Data fetching ─────────────────────────────────────────────────────────

  const fetchAttendance = useCallback(async () => {
    try {
      const res = await fetch(
        `${getApiBase()}/attendance/student/${studentId}`, { headers: authHeaders }
      );
      if (!res.ok) return;
      const data = await res.json();
      setAttendanceHistory(Array.isArray(data) ? data : []);
    } catch { /* non-critical */ }
  }, [studentId, token]);

  const fetchSubjectSummary = useCallback(async () => {
    try {
      const res = await fetch(
        `${getApiBase()}/attendance/student/${studentId}/subject-summary`,
        { headers: authHeaders }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setSubjectSummary(data);
    } catch { /* non-critical */ }
  }, [studentId, token]);

  const mapSession = useCallback((s: any): ActiveSession => ({
    id:           s.id,
    subject:      s.subject      ?? "",
    classroom:    s.classroom    ?? "",
    batch:        s.batch        ?? "",
    radiusMeters: s.radiusMeters ?? 100,
    wifiLocked:   s.wifiLocked   ?? false,
    wifiName:     s.wifiName     ?? s.wifiSsid ?? "",
    wifiBssid:    s.wifiBssid    ?? null,
    latitude:     s.latitude     ?? null,
    longitude:    s.longitude    ?? null,
    active:       s.active       ?? true,
    startTime:    s.startTime,
  }), []);

  const fetchActiveSession = useCallback(async () => {
    try {
      const url = studentBatch
        ? `${getApiBase()}/sessions/active?batch=${encodeURIComponent(studentBatch)}`
        : `${getApiBase()}/sessions/active`;
      const res = await fetch(url, { headers: authHeaders });
      if (!res.ok) return;
      const data: any[] = await res.json();
      if (data.length === 0) { setActiveSession(null); return; }

      setActiveSession((prev) => {
        if (prev?.id) {
          const match = data.find((s) => s.id === prev.id);
          return match ? mapSession(match) : null;
        }
        return mapSession(data[0]);
      });
    } catch { /* non-critical */ }
  }, [studentBatch, token, mapSession]);

  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch(
        `${getApiBase()}/messages/student/${studentId}`, { headers: authHeaders }
      );
      if (!res.ok) return;
      const msgs: TeacherMessage[] = await res.json();
      setMessages(Array.isArray(msgs) ? msgs : []);
      setUnreadCount(msgs.filter((m) => !m.read).length);
    } catch { /* non-critical */ }
  }, [studentId, token]);

  // ── WebSocket ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!notification) return;

    if (notification.type === "SESSION_STARTED") {
      setActiveSession({
        id:           notification.sessionId,
        subject:      notification.subject,
        classroom:    notification.classroom ?? "",
        batch:        notification.batch     ?? studentBatch,
        radiusMeters: 100,
        wifiLocked:   false,
        wifiName:     "",
        wifiBssid:    null,
        latitude:     null,
        longitude:    null,
        active:       true,
        startTime:    notification.startTime ?? new Date().toISOString(),
      });
      setTimeout(fetchActiveSession, 800);
      toast.info(`📣 ${notification.subject} session started!`);
      clearNotification();
      return;
    }

    if (notification.type === "SESSION_ENDED") {
      setActiveSession(null);
      setSessionStatus("idle");
      setShowFaceModal(false);
      setPendingCheckIn(null);
      setCheckInStage((prev) => (prev === "done" || prev === "failed" ? "idle" : prev));
      setTimeout(fetchActiveSession, 800);
      toast.warning(`🔒 ${notification.subject} session has ended.`);
      clearNotification();
      return;
    }

    clearNotification();
  }, [notification]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Initial load + poller ─────────────────────────────────────────────────

  useEffect(() => {
    if (!studentId) return;
    fetchAttendance();
    fetchActiveSession();
    fetchSubjectSummary();
    fetchMessages();
    const id = setInterval(() => {
      fetchAttendance();
      fetchSubjectSummary();
      fetchMessages();
      if (!activeSessionRef.current) fetchActiveSession();
    }, 5_000);
    return () => clearInterval(id);
  }, [studentId, studentBatch]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Mesh pre-registration ─────────────────────────────────────────────────

  useEffect(() => {
    if (!activeSession || !studentId) return;
    preRegisterForSession(String(activeSession.id), String(studentId));
  }, [activeSession?.id, studentId]);

  // ── Mesh broadcasting ─────────────────────────────────────────────────────

  useEffect(() => {
    if (sessionStatus === "temporary" && activeSession)
      startBroadcasting(String(activeSession.id), String(studentId), studentName, activeSession.wifiName ?? "");
    else
      stopBroadcasting();
    return () => stopBroadcasting();
  }, [sessionStatus, activeSession]);

  // ── Heartbeat timer → PATCH /finalize ─────────────────────────────────────

  useEffect(() => {
    if (sessionStatus !== "temporary") return;
    const start = Date.now();
    setEntryTime(new Date().toLocaleTimeString());

    const interval = setInterval(async () => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      setGeofenceElapsed(elapsed);
      setTimeInSession(elapsed);

      if (elapsed >= geofenceRequired) {
        clearInterval(interval);

        if (checkedInAttendanceId) {
          try {
            const res = await fetch(
              `${getApiBase()}/attendance/${checkedInAttendanceId}/finalize`,
              { method: "PATCH", headers: authHeaders }
            );
            if (res.ok) toast.success("✅ Full attendance confirmed!");
            else        toast.warning("Could not auto-confirm. Contact your teacher.");
          } catch {
            toast.error("Network error while finalizing attendance.");
          }
        } else {
          toast.success("✅ Full session completed!");
        }

        setSessionStatus("final");
        await fetchAttendance();
        await fetchSubjectSummary();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [sessionStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Messages ──────────────────────────────────────────────────────────────

  const handleMarkMessageRead = async (id: string) => {
    try {
      await fetch(`${getApiBase()}/messages/${id}/read`, { method: "PUT", headers: authHeaders });
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch { /* non-critical */ }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // CHECK-IN — STEP 1 of 2
  // ══════════════════════════════════════════════════════════════════════════

  const handleMarkAttendance = async () => {
    if (verifying || !activeSession) return;
    if (!activeSession.active) { toast.error("This session has already ended."); return; }

    setVerifying(true);
    setCheckInStage("locating");

    try {
      const position = await getPosition();

      setCheckInStage("verifying");
      const freshIp     = await refreshLocalIp();
      const net         = detectNetwork();
      const freshSubnet = freshIp ? freshIp.split(".").slice(0, 3).join(".") : "";
      const meshResult  = await getMeshResult(
        activeSession.id, studentId, activeSession.wifiName ?? "", freshIp, freshSubnet
      );

      console.log("[CheckIn] WiFi signals:", {
        isOnWifi:         net.isWifi || Boolean(freshIp),
        localIp:          freshIp,
        estimatedRssi:    net.averageRssi,
        signalStrength:   net.signalStrength,
        sessionWifiName:  activeSession.wifiName,
        sessionWifiBssid: activeSession.wifiBssid,
        studentWifiBssid: "(browser cannot read — always null)",
        expectedWifiPts:  (net.isWifi || Boolean(freshIp)) ? "20/20 (WiFi-only tier)" : "0/20",
      });

      await runValidation({
        position,
        sessionLat:              activeSession.latitude  ?? position.latitude,
        sessionLon:              activeSession.longitude ?? position.longitude,
        radiusMeters:            activeSession.radiusMeters ?? 100,
        bluetoothResult:         { detected: false, rssi: 0, deviceId: "" },
        networkInfo:             { ...net, localIp: freshIp, subnet: freshSubnet },
        meshPeerCount:           meshResult.peersDetected,
        storedDeviceFingerprint: "dummy",
        sessionWifiName:         activeSession.wifiName,
        wifiLocked:              activeSession.wifiLocked,
      });

      setCheckInStage("scoring");

      const isOnWifiNow = net.isWifi || Boolean(freshIp);

      const trust = calculateInitialScore({
        gpsPassed:      true,
        wifiBssidMatch: isOnWifiNow,
        deviceValid:    true,
        meshPeerCount:  meshResult.peersDetected,
        wifiPeerCount:  meshResult.wifiPeersDetected > 0
          ? meshResult.wifiPeersDetected
          : isOnWifiNow ? 1 : 0,
        averageRssi:    net.averageRssi ?? -65,
      });

      const breakdown: ScoreBreakdown = {
        total:     trust.breakdown.total,
        gps:       trust.breakdown.gps,
        wifi:      trust.breakdown.wifi,
        wifiPeers: trust.breakdown.wifiPeers,
        mesh:      trust.breakdown.mesh,
        rssi:      trust.breakdown.rssi,
        face:      0,
        pattern:   0,
      };

      setScoreBreakdown(breakdown);

      if (trust.breakdown.total < 30) {
        setCheckInStage("failed");
        toast.error(`Trust score too low (${trust.breakdown.total}%). Check location and WiFi.`);
        setVerifying(false);
        return;
      }

      setPendingCheckIn({
        trustScore:        trust.breakdown.total,
        breakdown,
        position,
        net:               { ...net, localIp: freshIp },
        meshResult,
        freshIp,
        livenessChallenge: "",
      });

      setCheckInStage("face");
      setShowFaceModal(true);

    } catch (err: any) {
      console.error(err);
      setCheckInStage("failed");
      toast.error("Check-in failed. Please try again.");
      setVerifying(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // CHECK-IN — STEP 2 of 2
  // ══════════════════════════════════════════════════════════════════════════

  const submitCheckIn = async (faceMatched: boolean, livenessChallenge: string) => {
    setShowFaceModal(false);

    if (!faceMatched) {
      setCheckInStage("failed");
      setPendingCheckIn(null);
      setVerifying(false);
      toast.error("Face verification failed. Check-in blocked.");
      return;
    }

    if (!pendingCheckIn || !activeSession) {
      setCheckInStage("idle");
      setVerifying(false);
      return;
    }

    setScoreBreakdown((prev) => {
      const faceScore    = 8;
      const patternScore = 5;
      const newTotal     = Math.min(100, prev.total + faceScore + patternScore);
      return { ...prev, face: faceScore, pattern: patternScore, total: newTotal };
    });

    const { trustScore, breakdown, position, net, meshResult, freshIp } = pendingCheckIn;

    setCheckInStage("submitting");
    const isFlagged = trustScore < 75;
    setWasPartiallyFlagged(isFlagged);

    try {
      const res = await fetch(`${getApiBase()}/attendance/checkin`, {
        method:  "POST",
        headers: authHeaders,
        body: JSON.stringify({
          studentId,
          studentName,
          batch:             studentBatch,
          sessionId:         activeSession.id,
          subject:           activeSession.subject,
          classroom:         activeSession.classroom,
          status:            "TEMP_PRESENT",
          date:              new Date().toISOString().split("T")[0],
          latitude:          position.latitude,
          longitude:         position.longitude,
          trustScore,
          networkType:       net.type,
          meshPeers:         meshResult.peersDetected,
          wifiPeers:         meshResult.wifiPeersDetected ?? 0,
          onWifi:            net.isWifi || Boolean(freshIp),
          averageRssi:       net.averageRssi,
          insideGeofence:    true,
          faceVerified:      faceMatched,
          livenessVerified:  true,
          livenessChallenge: livenessChallenge || "none",
          wifiBssid:         null,
          sessionWifiBssid:  activeSession.wifiBssid ?? null,
          sessionWifiName:   activeSession.wifiName  ?? null,
        }),
      });

      if (res.status === 409) {
        const err = await res.json().catch(() => ({}));
        toast.warning(err.error ?? "Already checked in for this session.");
        setCheckInStage("idle");
        setPendingCheckIn(null);
        setVerifying(false);
        return;
      }
      if (!res.ok) throw new Error(await res.text());

      const saved = await res.json();

      setCheckedInAttendanceId(saved.id ?? null);
      setCheckInStage("done");
      setSessionStatus("temporary");

      if (typeof saved.trustScore === "number" && saved.trustScore > 0) {
        setScoreBreakdown({
          total:     saved.trustScore,
          gps:       saved.spatialAnchorScore  ?? saved.gpsScore        ?? breakdown.gps,
          wifi:      saved.networkLinkScore    ?? saved.wifiScore       ?? breakdown.wifi,
          wifiPeers: saved.signalGhostsScore   ?? saved.wifiPeersScore  ?? breakdown.wifiPeers,
          mesh:      saved.meshPulseScore      ?? saved.meshScore       ?? breakdown.mesh,
          rssi:      saved.signalPurityScore   ?? saved.rssiScore       ?? breakdown.rssi,
          face:      saved.biometricGhostScore ?? saved.faceScore       ?? 8,
          pattern:   saved.patternShadowScore  ?? saved.patternScore    ?? 5,
        });
      }

      await fetchAttendance();
      await fetchSubjectSummary();

      const finalScore = saved.trustScore ?? trustScore;
      if (saved.finalStatus === "FLAGGED") {
        toast.warning(`⚠️ Partially present (score: ${finalScore}%). Stay for the full session!`);
      } else {
        toast.success(`✅ Check-in recorded (score: ${finalScore}%). Stay for the full session!`);
      }

    } catch (err: any) {
      console.error(err);
      setCheckInStage("failed");
      toast.error("Check-in failed. Please try again.");
    } finally {
      setPendingCheckIn(null);
      setVerifying(false);
    }
  };

  const handleFaceCancel = () => {
    setShowFaceModal(false);
    setPendingCheckIn(null);
    setCheckInStage("idle");
    setVerifying(false);
    toast.info("Check-in cancelled.");
  };

  // ── CSV export ────────────────────────────────────────────────────────────

  const exportAttendanceCSV = useCallback(() => {
    if (attendanceHistory.length === 0) { toast.error("No records to export"); return; }
    const rows = [["Date", "Subject", "Classroom", "Status", "Trust Score", "Duration"]];
    attendanceHistory.forEach((a) =>
      rows.push([
        a.date, a.subject || "General", a.classroom || "",
        a.finalStatus || a.status || "",
        String(a.trustScore      || 0),
        String(a.sessionDuration || 0) + "m",
      ])
    );
    const csv  = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `attendance-${studentName}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  }, [attendanceHistory, studentName]);

  // ── Derived stats ─────────────────────────────────────────────────────────

  const total      = attendanceHistory.length;
  const present    = attendanceHistory.filter((a) => (a.finalStatus || a.status) === "PRESENT").length;
  const flagged    = attendanceHistory.filter((a) => (a.finalStatus || a.status) === "FLAGGED").length;
  const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
  const isAtRisk   = percentage < 75;

  const chatContext = JSON.stringify({
    studentName,
    studentBatch,
    overallAttendance: `${percentage}%`,
    present,
    absent: total - present,
    flagged,
    isAtRisk,
    subjectSummary,
    activeSession: activeSession
      ? { subject: activeSession.subject, classroom: activeSession.classroom }
      : null,
    recentRecords: attendanceHistory.slice(0, 10),
  });

  const trendData = (() => {
    const weekMap: Record<number, { present: number; total: number }> = {};
    attendanceHistory.forEach((a) => {
      const week = Math.ceil(new Date(a.date).getDate() / 7);
      if (!weekMap[week]) weekMap[week] = { present: 0, total: 0 };
      weekMap[week].total++;
      if ((a.finalStatus || a.status) === "PRESENT") weekMap[week].present++;
    });
    const weeks = Object.keys(weekMap).sort((a, b) => Number(a) - Number(b));
    if (weeks.length === 0) return [1,2,3,4].map((w) => ({ name: `W${w}`, attendance: 0 }));
    return weeks.map((w) => ({
      name:       `W${w}`,
      attendance: weekMap[Number(w)].total > 0
        ? Math.round((weekMap[Number(w)].present / weekMap[Number(w)].total) * 100) : 0,
    }));
  })();

  const isOnWifi = networkInfo.isWifi || Boolean(localIp);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#f5f7fa]">

      {/* ── Face Verification Modal ── */}
      {showFaceModal && (
        <FaceVerificationModal
          studentId={studentId}
          onVerified={submitCheckIn}
          onClose={handleFaceCancel}
        />
      )}

      {/* ── Face Registration Modal ── */}
      {showFaceRegister && (
        <FaceRegistrationModal
          studentId={studentId}
          onDone={() => setShowFaceRegister(false)}
        />
      )}

      {/* ── Live Presence Verification Popup ── */}
      <AnimatePresence>
        {activeVerification && (
          <VerificationPopup
            verificationSessionId={activeVerification.verificationSessionId}
            timeoutSeconds={activeVerification.timeoutSeconds}
            expiresAt={activeVerification.expiresAt}
            subject={activeVerification.subject}
            teacherName={activeVerification.teacherName}
            studentId={studentId}
            onDone={() => dismiss()}
          />
        )}
      </AnimatePresence>

      <DashboardHeader role="student" name={studentName} unreadCount={unreadCount} />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ── Password Security Banner ── */}
        {!passwordChanged && (
          <div className="flex items-start gap-3 bg-yellow-50 border border-yellow-300 text-yellow-800 px-4 py-3 rounded-xl">
            <KeyRound size={18} className="mt-0.5 shrink-0 text-yellow-600" />
            <div>
              <p className="text-sm font-semibold">Security Notice</p>
              <p className="text-sm">
                Your account is using the default password. Please change it in{" "}
                <button
                  onClick={() => setActiveTab("profile")}
                  className="underline font-semibold text-yellow-700 hover:text-yellow-900"
                >
                  Profile Settings
                </button>
                {" "}to secure your account.
              </p>
            </div>
          </div>
        )}

        {/* ── WebSocket notification banner ── */}
        <AnimatePresence>
          {notification && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className={`flex items-center gap-3 border rounded-xl px-4 py-3 text-sm font-medium ${
                notification.type === "SESSION_STARTED"
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : "bg-red-50 border-red-300 text-red-800"
              }`}
            >
              <span className="text-lg">{notification.type === "SESSION_STARTED" ? "📣" : "🔒"}</span>
              <span className="flex-1">
                {notification.type === "SESSION_STARTED"
                  ? `Session started: ${notification.subject} in ${notification.classroom ?? ""}. Mark your attendance now!`
                  : `Session ended: ${notification.subject}. Attendance is now locked.`}
              </span>
              <button onClick={clearNotification} className="text-gray-400 hover:text-gray-600 px-1">✕</button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Hero stat banner ── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          className={`relative overflow-hidden rounded-2xl p-6 text-white shadow-lg ${
            isAtRisk
              ? "bg-gradient-to-br from-orange-500 via-rose-500 to-pink-600"
              : "bg-gradient-to-br from-teal-500 via-emerald-500 to-cyan-600"
          }`}
        >
          <div className="absolute inset-0 opacity-10 pointer-events-none">
            <div className="absolute top-0 right-0 w-72 h-72 rounded-full bg-white -translate-y-1/2 translate-x-1/4" />
            <div className="absolute bottom-0 left-0 w-48 h-48 rounded-full bg-white translate-y-1/2 -translate-x-1/4" />
          </div>
          <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-white/70 text-sm font-medium mb-1">Welcome back, {studentName.split(" ")[0]} 👋</p>
              <div className="flex items-end gap-3">
                <span className="text-6xl font-black tracking-tight">{percentage}%</span>
                <div className="mb-2">
                  <p className="text-white/80 text-sm font-medium">Overall Attendance</p>
                  <p className="text-white/60 text-xs">{present} of {total} classes</p>
                </div>
              </div>
              <div className="mt-3 inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-sm rounded-full px-3 py-1 text-xs font-semibold">
                {isAtRisk
                  ? <><AlertTriangle size={12} /> At Risk — below 75% threshold</>
                  : <><Star size={12} /> Good Standing</>}
              </div>
            </div>
            <div className="flex flex-col items-end gap-3">
              <div className={`flex items-center gap-2 text-xs font-medium px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm ${connected ? "text-white" : "text-white/50"}`}>
                <span className={`w-2 h-2 rounded-full ${connected ? "bg-white animate-pulse" : "bg-white/30"}`} />
                {connected ? "Live updates" : "Reconnecting…"}
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Present", value: present },
                  { label: "Absent",  value: total - present },
                  { label: "Flagged", value: flagged },
                ].map((s) => (
                  <div key={s.label} className="bg-white/20 backdrop-blur-sm rounded-xl px-4 py-3 text-center">
                    <p className="text-2xl font-bold">{s.value}</p>
                    <p className="text-white/70 text-xs mt-0.5">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="relative mt-5">
            <div className="flex justify-between text-xs text-white/60 mb-1.5">
              <span>Attendance Progress</span><span>75% required</span>
            </div>
            <div className="h-2 bg-white/20 rounded-full overflow-hidden">
              <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }}
                transition={{ duration: 1, delay: 0.3, ease: "easeOut" }} className="h-full bg-white rounded-full" />
            </div>
            <div className="absolute top-5 left-[75%] w-px h-2 bg-white/60" />
          </div>
        </motion.div>

        {/* ── Quick stats row ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Subjects", value: subjectSummary.length || "—",   icon: <BookOpen size={16} />, color: "text-indigo-600 bg-indigo-50" },
            { label: "Batch",    value: studentBatch || "N/A",           icon: <Activity size={16} />, color: "text-teal-600 bg-teal-50" },
            { label: "Session",  value: activeSession ? "Live" : "None", icon: <Radio size={16} />,    color: activeSession ? "text-emerald-600 bg-emerald-50" : "text-gray-400 bg-gray-100" },
            { label: "Network",  value: isOnWifi ? "WiFi" : "Mobile",    icon: <Wifi size={16} />,     color: isOnWifi ? "text-blue-600 bg-blue-50" : "text-gray-400 bg-gray-100" },
          ].map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 flex items-center gap-3"
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${s.color}`}>{s.icon}</div>
              <div>
                <p className="text-xs text-gray-400">{s.label}</p>
                <p className="text-sm font-bold text-gray-800">{s.value}</p>
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── Tab nav ── */}
        <div className="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm w-fit">
          {([
            { v: "dashboard" as const, icon: <Network size={14} />,       label: "Dashboard" },
            { v: "messages"  as const, icon: <MessageSquare size={14} />, label: "Messages"  },
            { v: "qr"        as const, icon: <QrCode size={14} />,        label: "QR Scan"   },
            { v: "profile"   as const, icon: <User size={14} />,          label: "Profile"   },
          ]).map(({ v, icon, label }) => (
            <button key={v} onClick={() => setActiveTab(v)}
              className={`relative flex items-center gap-2 py-2 px-4 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === v
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-gray-500 hover:text-gray-800 hover:bg-gray-50"
              }`}
            >
              {icon} {label}
              {v === "messages" && unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">

          {/* ════ DASHBOARD TAB ════ */}
          {activeTab === "dashboard" && (
            <motion.div key="dashboard"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="space-y-6"
            >
              {/* Session banner */}
              {activeSession ? (
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-emerald-800">
                        {activeSession.subject} · {activeSession.classroom}
                      </p>
                      <p className="text-xs text-emerald-600">
                        {activeSession.radiusMeters}m radius
                        {activeSession.batch ? ` · Batch ${activeSession.batch}` : ""}
                        {activeSession.latitude
                          ? ` · 📍 ${activeSession.latitude.toFixed(4)}, ${activeSession.longitude?.toFixed(4)}`
                          : " · ⚠️ No GPS anchor"}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full">● Live</span>
                </div>
              ) : (
                <div className="flex items-center gap-3 bg-gray-100 border border-gray-200 rounded-xl px-5 py-3 text-sm text-gray-500">
                  <Network size={15} className="text-gray-400" />
                  {studentBatch
                    ? `No active session for batch ${studentBatch}`
                    : "No active session right now"}
                </div>
              )}

              {/* ── Charts grid: NeuralCheckIn + Weekly Trend ── */}
              <div className="grid lg:grid-cols-5 gap-6">

                {/* ── LEFT: Neural Check-in + GeofenceStatusBadge ── */}
                <div className="lg:col-span-2 space-y-3">
                  <NeuralCheckIn
                    activeSession={activeSession}
                    sessionStatus={sessionStatus}
                    checkInStage={checkInStage}
                    scoreBreakdown={scoreBreakdown}
                    wasPartiallyFlagged={wasPartiallyFlagged}
                    geofenceElapsed={geofenceElapsed}
                    geofenceRequired={geofenceRequired}
                    entryTime={entryTime}
                    isOnWifi={isOnWifi}
                    signalLabel={networkInfo.signalStrength || "WiFi"}
                    onCheckIn={handleMarkAttendance}
                    onRegisterFace={() => setShowFaceRegister(true)}
                    onRetry={handleMarkAttendance}
                  />

                  {sessionStatus === "temporary" && (
                    <GeofenceStatusBadge
                      status={locationHeartbeat.status}
                      distanceMeters={locationHeartbeat.distanceMeters}
                      insideGeofence={locationHeartbeat.insideGeofence}
                      pingCount={locationHeartbeat.pingCount}
                      lastError={locationHeartbeat.lastError}
                      outSeconds={outSeconds}
                      thresholdSeconds={600}
                    />
                  )}
                </div>

                {/* ── RIGHT: Weekly Trend chart ── */}
                <div className="lg:col-span-3">
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                    <h2 className="font-bold text-gray-800 flex items-center gap-2 mb-4">
                      <Activity size={16} className="text-teal-600" /> Weekly Trend
                    </h2>
                    <ResponsiveContainer width="100%" height={160}>
                      <AreaChart data={trendData}>
                        <defs>
                          <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#0d9488" stopOpacity={0.18} />
                            <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Area type="monotone" dataKey="attendance" stroke="#0d9488" strokeWidth={2.5} fill="url(#grad)"
                          dot={{ fill: "#0d9488", r: 4, strokeWidth: 2, stroke: "#fff" }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <StudentAttendanceView
                attendanceHistory={attendanceHistory}
                subjectSummary={subjectSummary}
                studentName={studentName}
                studentBatch={studentBatch}
                onExportCSV={exportAttendanceCSV}
              />

            </motion.div>
          )}

          {/* ════ MESSAGES TAB ════ */}
          {activeTab === "messages" && (
            <motion.div key="messages"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-800 flex items-center gap-2">
                  <MessageSquare size={17} className="text-teal-600" /> Messages from Teacher
                </h2>
                {unreadCount > 0 && (
                  <span className="text-xs font-semibold px-2.5 py-1 bg-red-100 text-red-600 rounded-full">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-xs text-amber-700">
                <Bell size={12} /> Read-only inbox — contact your teacher directly to reply.
              </div>
              {messages.length === 0 ? (
                <div className="text-center py-16 text-gray-400">
                  <MessageSquare size={36} className="mx-auto mb-3 opacity-20" />
                  <p className="text-sm">No messages yet.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((m, i) => (
                    <motion.div key={m.id}
                      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      onClick={() => !m.read && handleMarkMessageRead(m.id)}
                      className={`rounded-xl border p-4 cursor-pointer transition-all ${
                        m.read ? "bg-gray-50 border-gray-200" : "bg-teal-50 border-teal-200 shadow-sm"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-teal-600 text-white text-sm font-bold flex items-center justify-center flex-shrink-0">
                            {m.fromName?.charAt(0) || "T"}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-800">{m.fromName}</p>
                            <p className="text-xs text-gray-400">Teacher</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            m.broadcast ? "bg-teal-100 text-teal-700" : "bg-blue-100 text-blue-700"
                          }`}>
                            {m.broadcast ? "📢 Class" : "👤 Personal"}
                          </span>
                          {!m.read && <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />}
                          <span className="text-xs text-gray-400">
                            {m.timestamp
                              ? new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                              : ""}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-gray-700 pl-11 leading-relaxed">{m.text}</p>
                      {!m.read && <p className="text-xs text-teal-500 pl-11 mt-1.5">Tap to mark as read</p>}
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ════ QR TAB ════ */}
          {activeTab === "qr" && (
            <motion.div key="qr"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                    <QrCode size={20} className="text-teal-600" /> QR Check-in
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">Scan your teacher's QR code to mark attendance</p>
                </div>
                {activeSession && (
                  <span className="text-xs font-semibold px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-full">
                    ● {activeSession.subject} active
                  </span>
                )}
              </div>
              {!activeSession && (
                <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-700">
                  <AlertTriangle size={15} /> No active session. Your teacher must start one first.
                </div>
              )}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                <StudentQrScanner />
              </div>
              <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 text-xs text-teal-700">
                <CheckCircle2 size={14} /> After a successful scan, attendance is submitted automatically.
              </div>
            </motion.div>
          )}

          {/* ════ PROFILE TAB ════ */}
          {activeTab === "profile" && (
            <motion.div key="profile"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
            >
              <StudentProfilePanel
                onPasswordChanged={() => {
                  setPasswordChanged(true);
                  localStorage.setItem("passwordChanged", "true");
                }}
              />
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* ── AI Chat Widget ── */}
      <AIChatWidget context={chatContext} role="student" userName={studentName} />
    </div>
  );
};

export default StudentDashboard;