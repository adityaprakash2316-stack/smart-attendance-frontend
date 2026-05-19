// src/components/TeacherHeartbeatMonitor.tsx
import { useState, useEffect, useCallback } from "react";
import { Activity, Wifi, MapPin, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getAttendanceBySession } from "@/lib/api";

interface StudentHeartbeat {
  studentId:   number;
  studentName: string;
  trustScore:  number;
  wifiPeers:   number;
  meshPeers:   number;
  onWifi:      boolean;
  verified:    boolean;
  finalStatus: string;
}

interface Props {
  sessionId: number | null;
}

export default function TeacherHeartbeatMonitor({ sessionId }: Props) {
  const [students, setStudents] = useState<StudentHeartbeat[]>([]);

  const fetchData = useCallback(async () => {
    if (!sessionId) return;
    try {
      const data = await getAttendanceBySession(sessionId);
      const arr  = Array.isArray(data) ? data : [];
      setStudents(arr.map((a: any) => ({
        studentId:   a.studentId,
        studentName: a.studentName || "Unknown",
        trustScore:  a.trustScore  || 0,
        wifiPeers:   a.wifiPeers   || 0,
        meshPeers:   a.meshPeers   || 0,
        onWifi:      a.onWifi      || false,
        verified:    a.verified    || false,
        finalStatus: a.finalStatus || a.status || "ABSENT",
      })));
    } catch { /* ignore */ }
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    fetchData();
    const id = setInterval(fetchData, 15_000);
    return () => clearInterval(id);
  }, [sessionId, fetchData]);

  const statusColor = (status: string) => {
    switch (status) {
      case "FINAL_PRESENT": return "bg-green-100 text-green-700";
      case "TEMP_PRESENT":  return "bg-blue-100 text-blue-700";
      case "FLAGGED":       return "bg-amber-100 text-amber-700";
      default:              return "bg-red-100 text-red-500";
    }
  };

  if (!sessionId) {
    return (
      <div className="text-center py-8 text-gray-400">
        <Activity size={32} className="mx-auto mb-2 opacity-30" />
        <p className="text-sm">Start a session to monitor students</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <Activity size={16} className="text-teal-600" /> Live Student Monitor
        </h3>
        <Badge className="bg-green-100 text-green-700 text-xs animate-pulse">● Live</Badge>
      </div>

      {students.length === 0 ? (
        <p className="text-center text-gray-400 text-sm py-4">Waiting for students to check in...</p>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {students.map(s => (
            <div key={s.studentId} className="border rounded-lg px-3 py-2.5 flex items-center justify-between bg-gray-50">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center">
                  <span className="text-xs font-bold text-teal-700">{s.studentName.charAt(0)}</span>
                </div>
                <div>
                  <p className="text-sm font-medium">{s.studentName}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="flex items-center gap-0.5 text-[10px] text-gray-400">
                      <Shield size={10} /> {s.trustScore}%
                    </span>
                    <span className="flex items-center gap-0.5 text-[10px] text-gray-400">
                      <Wifi size={10} /> {s.wifiPeers} peers
                    </span>
                    {s.onWifi && (
                      <span className="text-[10px] text-green-600">WiFi ✓</span>
                    )}
                  </div>
                </div>
              </div>
              <Badge className={`text-[10px] ${statusColor(s.finalStatus)}`}>
                {s.finalStatus.replace("_", " ")}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}