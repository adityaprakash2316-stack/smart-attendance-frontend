// src/pages/TimetablePage.tsx
import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Calendar, RefreshCw, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import DashboardHeader from "@/components/DashboardHeader";
import TimetableWeeklyView from "@/components/TimetableWeeklyView";
import TimetableCSVUpload from "@/components/TimetableCSVUpload";
import { getTimetable, clearAllTimetable } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

interface TimetableEntry {
  id: number; subject: string; classroom: string; batch: string;
  semester: string; dayOfWeek: string; startTime: string; endTime: string;
}

export default function TimetablePage() {
  const { profile } = useAuth();
  const storedTeacher = JSON.parse(localStorage.getItem("teacher") || "{}");
  const teacherId = String(profile?.id ?? storedTeacher?.id ?? "");
  const teacherName = profile?.name ?? storedTeacher?.name ?? "Teacher";

  const [entries,    setEntries]    = useState<TimetableEntry[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [activeTab,  setActiveTab]  = useState<"view" | "upload">("view");

  const fetchEntries = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    try {
      const data = await getTimetable(teacherId);
      setEntries(Array.isArray(data) ? data : []);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [teacherId]);

  useEffect(() => { fetchEntries(); }, [fetchEntries]);

  const handleClearAll = async () => {
    if (!confirm("Clear all timetable entries? This cannot be undone.")) return;
    try {
      await clearAllTimetable();
      setEntries([]);
      toast.success("Timetable cleared");
    } catch { toast.error("Failed to clear timetable"); }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardHeader role="teacher" name={teacherName} />
      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Calendar size={24} className="text-teal-600" /> My Timetable
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              {entries.length} entries across {new Set(entries.map(e => e.dayOfWeek)).size} days
            </p>
          </div>
          <div className="flex gap-2">
            <Button onClick={fetchEntries} variant="outline" size="sm" className="gap-1.5">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
            {entries.length > 0 && (
              <Button onClick={handleClearAll} variant="outline" size="sm"
                className="gap-1.5 text-red-500 border-red-300 hover:bg-red-50">
                <Trash2 size={14} /> Clear All
              </Button>
            )}
          </div>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 bg-gray-200 p-1 rounded-xl w-fit">
          {([["view", "View Schedule"], ["upload", "Upload CSV"]] as const).map(([v, label]) => (
            <button key={v} onClick={() => setActiveTab(v)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === v ? "bg-white shadow text-gray-900" : "text-gray-500"}`}>
              {label}
            </button>
          ))}
        </div>

        {activeTab === "view" ? (
          <div className="bg-white rounded-xl shadow p-6">
            {loading ? (
              <div className="text-center py-8 text-gray-400">Loading timetable...</div>
            ) : (
              <TimetableWeeklyView entries={entries} onRefresh={fetchEntries} showDelete />
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Upload Timetable CSV</h2>
            <TimetableCSVUpload teacherId={teacherId} onSuccess={() => { fetchEntries(); setActiveTab("view"); }} />
          </div>
        )}
      </main>
    </div>
  );
}