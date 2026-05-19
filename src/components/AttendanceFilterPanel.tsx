// src/components/AttendanceFilterPanel.tsx
import { useState, useEffect, useCallback } from "react";
import { Filter, RefreshCw, Download, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getApiBase, exportAttendanceExcel } from "@/lib/api";
import { downloadBlob } from "@/lib/utils";
import { toast } from "sonner";

interface AttendanceRecord {
  id: number;
  studentName: string;
  studentId: number;
  subject: string;
  classroom: string;
  batch: string;
  date: string;
  finalStatus: string;
  trustScore: number;
  sessionDuration: number;
}

interface Props {
  token: string;
  defaultSubject?: string;
  defaultBatch?: string;
  defaultClassroom?: string;
  showExport?: boolean;
}

const statusColor: Record<string, string> = {
  FINAL_PRESENT: "bg-emerald-100 text-emerald-700",
  TEMP_PRESENT:  "bg-blue-100 text-blue-700",
  FLAGGED:       "bg-amber-100 text-amber-700",
  ABSENT:        "bg-red-100 text-red-500",
};

export default function AttendanceFilterPanel({
  token, defaultSubject = "", defaultBatch = "",
  defaultClassroom = "", showExport = true,
}: Props) {
  const [records, setRecords]       = useState<AttendanceRecord[]>([]);
  const [loading, setLoading]       = useState(false);
  const [subject, setSubject]       = useState(defaultSubject);
  const [batch, setBatch]           = useState(defaultBatch);
  const [classroom, setClassroom]   = useState(defaultClassroom);
  const [date, setDate]             = useState("");
  const [search, setSearch]         = useState("");

  // Unique values for filter dropdowns
  const [subjects, setSubjects]     = useState<string[]>([]);
  const [batches, setBatches]       = useState<string[]>([]);
  const [classrooms, setClassrooms] = useState<string[]>([]);

  const authHeaders = { Authorization: `Bearer ${token}` };

  const fetchFiltered = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (subject)   params.set("subject",   subject);
      if (batch)     params.set("batch",     batch);
      if (classroom) params.set("classroom", classroom);
      if (date)      params.set("date",      date);

      const res = await fetch(
        `${getApiBase()}/attendance/filter?${params.toString()}`,
        { headers: authHeaders }
      );
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const list: AttendanceRecord[] = Array.isArray(data) ? data : [];
      setRecords(list);

      // Build unique filter options
      setSubjects([...new Set(list.map(r => r.subject).filter(Boolean))]);
      setBatches([...new Set(list.map(r => r.batch).filter(Boolean))]);
      setClassrooms([...new Set(list.map(r => r.classroom).filter(Boolean))]);
    } catch {
      toast.error("Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, [subject, batch, classroom, date, token]);

  useEffect(() => { fetchFiltered(); }, [fetchFiltered]);

  const filtered = records.filter(r => {
    const q = search.toLowerCase();
    return !q || r.studentName?.toLowerCase().includes(q);
  });

  const present  = filtered.filter(r => r.finalStatus === "FINAL_PRESENT").length;
  const flagged  = filtered.filter(r => r.finalStatus === "FLAGGED").length;
  const pct      = filtered.length > 0 ? Math.round((present / filtered.length) * 100) : 0;

  const handleExport = async () => {
    try {
      const blob = await exportAttendanceExcel();
      downloadBlob(blob, `attendance-${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success("Exported");
    } catch { toast.error("Export failed"); }
  };

  const selectCls = "border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-800 dark:border-gray-700";

  return (
    <div className="space-y-4">

      {/* Filter bar */}
      <div className="flex flex-wrap gap-3 items-end">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-600">
          <Filter size={15} /> Filter by:
        </div>

        {/* Subject */}
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Subject</label>
          <select value={subject} onChange={e => setSubject(e.target.value)} className={selectCls}>
            <option value="">All Subjects</option>
            {subjects.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {/* Batch */}
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Batch</label>
          <select value={batch} onChange={e => setBatch(e.target.value)} className={selectCls}>
            <option value="">All Batches</option>
            {batches.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>

        {/* Classroom */}
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Classroom</label>
          <select value={classroom} onChange={e => setClassroom(e.target.value)} className={selectCls}>
            <option value="">All Rooms</option>
            {classrooms.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {/* Date */}
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Date</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className={selectCls} />
        </div>

        <Button onClick={fetchFiltered} variant="outline" size="sm" className="gap-1.5 self-end">
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Apply
        </Button>

        {(subject || batch || classroom || date) && (
          <Button onClick={() => { setSubject(""); setBatch(""); setClassroom(""); setDate(""); }}
            variant="ghost" size="sm" className="text-red-500 self-end text-xs">
            Clear Filters
          </Button>
        )}

        {showExport && (
          <Button onClick={handleExport} size="sm"
            className="ml-auto bg-blue-600 hover:bg-blue-700 text-white gap-1.5 self-end">
            <Download size={13} /> Export Excel
          </Button>
        )}
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total",   value: filtered.length, color: "bg-gray-100 text-gray-700" },
          { label: "Present", value: present,          color: "bg-emerald-100 text-emerald-700" },
          { label: "Flagged", value: flagged,          color: "bg-amber-100 text-amber-700" },
          { label: "Rate",    value: `${pct}%`,        color: pct >= 75 ? "bg-teal-100 text-teal-700" : "bg-red-100 text-red-600" },
        ].map(s => (
          <div key={s.label} className={`${s.color} rounded-xl px-4 py-3 text-center`}>
            <p className="text-2xl font-black">{s.value}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-70">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-3 text-gray-400" />
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search student name..."
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:border-gray-700" />
      </div>

      {/* Records */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-300">No records match filters</div>
      ) : (
        <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
          {filtered.map((r, i) => (
            <div key={r.id}
              className="flex items-center justify-between bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-xl px-4 py-3 hover:shadow-sm transition-shadow">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-sm font-bold">
                  {r.studentName?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-sm">{r.studentName}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {r.subject} · {r.classroom} · {r.batch} · {r.date}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-400 font-mono">{r.trustScore}%</span>
                <Badge className={`text-xs ${statusColor[r.finalStatus] || "bg-gray-100 text-gray-500"}`}>
                  {r.finalStatus?.replace("_", " ")}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}