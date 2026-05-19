// src/components/admin/AdminSessionManagement.tsx
import { useState, useEffect } from "react";
import { Radio, StopCircle, RefreshCw, MapPin, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAllSessions, endSession } from "@/lib/api";
import { toast } from "sonner";

interface Session {
  id: number;
  subject: string;
  classroom: string;
  batch: string;
  active: boolean;
  totalPresent: number;
  startTime: string;
  teacherId: string;
  radiusMeters: number;
}

export default function AdminSessionManagement() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const data = await getAllSessions();
      setSessions(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load sessions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleEnd = async (id: number) => {
    try {
      await endSession(id);
      setSessions(prev => prev.map(s => s.id === id ? { ...s, active: false } : s));
      toast.success("Session ended successfully");
    } catch {
      toast.error("Failed to end session");
    }
  };

  const active   = sessions.filter(s => s.active);
  const inactive = sessions.filter(s => !s.active);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Radio size={22} /> Live Session Management
        </h2>
        <Button onClick={fetchSessions} variant="outline" size="sm" className="gap-2">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </Button>
      </div>

      {/* Active Sessions */}
      {active.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-emerald-600 mb-3">
            ● LIVE SESSIONS ({active.length})
          </p>
          {active.map(s => (
            <div
              key={s.id}
              className="border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl p-5 mb-4"
            >
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-bold text-lg">{s.subject}</p>
                  <div className="flex gap-4 text-sm text-gray-600 dark:text-gray-400 mt-2">
                    <span className="flex items-center gap-1"><MapPin size={16} /> {s.classroom}</span>
                    <span>Batch: {s.batch}</span>
                    <span className="flex items-center gap-1"><Users size={16} /> {s.totalPresent} present</span>
                  </div>
                </div>
                <Button
                  onClick={() => handleEnd(s.id)}
                  variant="destructive"
                  size="sm"
                  className="gap-2"
                >
                  <StopCircle size={16} /> End Session
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recent Sessions */}
      <div>
        <p className="text-sm font-semibold text-gray-500 mb-3">RECENT SESSIONS</p>
        {inactive.length === 0 ? (
          <p className="text-center py-8 text-gray-400">No past sessions</p>
        ) : (
          inactive.slice(0, 8).map(s => (
            <div
              key={s.id}
              className="flex justify-between items-center border rounded-xl p-4 mb-3 bg-white dark:bg-gray-900"
            >
              <div>
                <p className="font-medium">{s.subject}</p>
                <p className="text-xs text-gray-500">{s.classroom} • {s.batch}</p>
              </div>
              <Badge variant="secondary">Ended</Badge>
            </div>
          ))
        )}
      </div>
    </div>
  );
}