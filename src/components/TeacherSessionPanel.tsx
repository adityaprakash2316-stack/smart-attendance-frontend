// src/components/TeacherSessionPanel.tsx
import { useState, useEffect } from "react";
import { 
  Users, Clock, MapPin, AlertTriangle, Download, 
  StopCircle, Edit3, RefreshCw 
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

interface AttendanceRow {
  studentId: number;
  studentName: string;
  batch: string;
  finalStatus: "PRESENT" | "ABSENT";
  trustScore: number;
  insideGeofence: boolean;
  lateSubmission: boolean;
  ipMismatch: boolean;
  overriddenBy: string | null;
  overrideReason: string | null;
}

interface Session {
  id: number;
  subject: string;
  classroom: string;
  batch: string;
  active: boolean;
  startTime: string;
  endTime?: string;
  sessionDuration?: string;
}

interface Props {
  session: Session;
  teacherId: string;
  onSessionEnded?: (session: Session) => void;
}

export default function TeacherSessionPanel({ session: initialSession, teacherId, onSessionEnded }: Props) {
  const [session, setSession] = useState<Session>(initialSession);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [ending, setEnding] = useState(false);

  // Override Modal State
  const [overrideTarget, setOverrideTarget] = useState<AttendanceRow | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<"PRESENT" | "ABSENT">("PRESENT");
  const [overrideReason, setOverrideReason] = useState("");
  const [overriding, setOverriding] = useState(false);

  const API = import.meta.env.VITE_API_URL ?? "http://localhost:8081";

  // Fetch Attendance
  const fetchAttendance = async () => {
    try {
      const res = await fetch(`${API}/sessions/${session.id}/export`);
      if (!res.ok) throw new Error("Failed to load attendance");
      const data = await res.json();
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error(err.message || "Failed to load attendance");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();

    // Auto refresh every 10 seconds
    const interval = setInterval(() => {
      if (session.active) fetchAttendance();
    }, 10000);

    return () => clearInterval(interval);
  }, [session.id, session.active]);

  // End Session
  const handleEndSession = async () => {
    if (!confirm("Are you sure you want to end this session?")) return;

    setEnding(true);
    try {
      const res = await fetch(`${API}/sessions/${session.id}/end`, { method: "PUT" });
      if (!res.ok) throw new Error("Failed to end session");

      const updated = await res.json();
      setSession(updated);
      onSessionEnded?.(updated);
      toast.success("Session ended successfully");
    } catch (err: any) {
      toast.error(err.message || "Failed to end session");
    } finally {
      setEnding(false);
    }
  };

  // Override
  const openOverride = (row: AttendanceRow) => {
    setOverrideTarget(row);
    setOverrideStatus(row.finalStatus === "PRESENT" ? "ABSENT" : "PRESENT");
    setOverrideReason("");
  };

  const submitOverride = async () => {
    if (!overrideTarget) return;
    setOverriding(true);

    try {
      const res = await fetch(
        `${API}/sessions/${session.id}/attendance/${overrideTarget.studentId}/override`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: overrideStatus,
            reason: overrideReason,
            teacherId,
          }),
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Override failed");
      }

      toast.success("Attendance overridden successfully");
      await fetchAttendance();
      setOverrideTarget(null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setOverriding(false);
    }
  };

  // CSV Export
  const exportCsv = () => {
    const headers = ["Student ID", "Name", "Batch", "Status", "Trust Score", "Geofence", "Late", "IP Mismatch", "Overridden"];
    const csvContent = [
      headers.join(","),
      ...rows.map(r => [
        r.studentId,
        `"${r.studentName}"`,
        r.batch,
        r.finalStatus,
        r.trustScore,
        r.insideGeofence ? "Yes" : "No",
        r.lateSubmission ? "Yes" : "No",
        r.ipMismatch ? "Yes" : "No",
        r.overriddenBy ? "Yes" : "No"
      ].join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `session_${session.id}_${session.subject}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success("CSV exported successfully");
  };

  const presentCount = rows.filter(r => r.finalStatus === "PRESENT").length;
  const flaggedCount = rows.filter(r => r.lateSubmission || r.ipMismatch).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-2xl">{session.subject}</CardTitle>
              <p className="text-gray-500 mt-1">
                {session.classroom} • Batch {session.batch} • Started at {new Date(session.startTime).toLocaleTimeString()}
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={exportCsv} variant="outline" className="gap-2">
                <Download size={16} /> Export CSV
              </Button>
              {session.active && (
                <Button 
                  onClick={handleEndSession} 
                  disabled={ending}
                  variant="destructive"
                  className="gap-2"
                >
                  <StopCircle size={16} />
                  {ending ? "Ending..." : "End Session"}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-4xl font-bold text-green-600">{presentCount}</div>
            <p className="text-sm text-gray-500">Present</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-4xl font-bold text-red-600">{rows.length - presentCount}</div>
            <p className="text-sm text-gray-500">Absent</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-4xl font-bold text-amber-600">{flaggedCount}</div>
            <p className="text-sm text-gray-500">Flagged</p>
          </CardContent>
        </Card>
      </div>

      {/* Attendance Table */}
      <Card>
        <CardHeader>
          <CardTitle>Live Attendance</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center py-8 text-gray-500">Loading attendance...</p>
          ) : rows.length === 0 ? (
            <p className="text-center py-8 text-gray-500">No students have checked in yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-4">Student</th>
                    <th className="text-center py-3 px-4">Status</th>
                    <th className="text-center py-3 px-4">Trust Score</th>
                    <th className="text-center py-3 px-4">Geofence</th>
                    <th className="text-center py-3 px-4">Flags</th>
                    <th className="text-center py-3 px-4">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.studentId} className="border-b hover:bg-gray-50 dark:hover:bg-gray-800">
                      <td className="py-4 px-4 font-medium">{row.studentName}</td>
                      <td className="py-4 px-4 text-center">
                        <Badge variant={row.finalStatus === "PRESENT" ? "default" : "destructive"}>
                          {row.finalStatus}
                        </Badge>
                      </td>
                      <td className="py-4 px-4 text-center font-semibold">
                        {row.trustScore}%
                      </td>
                      <td className="py-4 px-4 text-center">
                        {row.insideGeofence ? "✅" : "❌"}
                      </td>
                      <td className="py-4 px-4 text-center">
                        {(row.lateSubmission || row.ipMismatch) && (
                          <div className="flex gap-1 justify-center">
                            {row.lateSubmission && <Badge variant="outline">Late</Badge>}
                            {row.ipMismatch && <Badge variant="destructive">IP Mismatch</Badge>}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Button 
                          size="sm" 
                          variant="outline" 
                          onClick={() => openOverride(row)}
                        >
                          <Edit3 size={14} className="mr-1" /> Override
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Override Modal - You can use a Dialog component from Shadcn here */}
      {/* ... (modal code can be added if needed) */}
    </div>
  );
}