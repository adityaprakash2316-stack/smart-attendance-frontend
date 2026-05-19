// src/components/TimetablePanel.tsx
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, Clock, MapPin, Users, Upload, Plus,
  Trash2, Zap, BookOpen, RefreshCw, CheckCircle2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getApiBase } from "@/lib/api";
import { toast } from "sonner";

interface TimetableSlot {
  id: number;
  teacherId: string;
  subject: string;
  classroom: string;
  batch: string;
  semester: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
}

interface Props {
  teacherId: string;
  token: string;
  onSessionStarted?: (session: any) => void;
  readOnly?: boolean;
  batch?: string;
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DAY_LABELS: Record<string, string> = {
  MON: "Monday", TUE: "Tuesday", WED: "Wednesday",
  THU: "Thursday", FRI: "Friday", SAT: "Saturday",
};

// Maps JS getDay() (0=Sun…6=Sat) to our day codes.
// Falls back to "MON" for Sunday so the UI never crashes.
const JS_DAY_TO_CODE: Record<number, string> = {
  0: "MON", // Sunday → default to Monday (no classes defined for Sun)
  1: "MON",
  2: "TUE",
  3: "WED",
  4: "THU",
  5: "FRI",
  6: "SAT",
};

const getTodayCode = (): string => JS_DAY_TO_CODE[new Date().getDay()] ?? "MON";
const TODAY = getTodayCode();

export default function TimetablePanel({
  teacherId, token, onSessionStarted, readOnly = false, batch,
}: Props) {
  const [slots, setSlots]           = useState<TimetableSlot[]>([]);
  const [todaySlots, setTodaySlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading]       = useState(true);
  // Default activeDay is always a valid key in DAYS
  const [activeDay, setActiveDay]   = useState<string>(TODAY);
  const [showAdd, setShowAdd]       = useState(false);
  const [startingId, setStartingId] = useState<number | null>(null);
  const [importing, setImporting]   = useState(false);
  const fileRef                     = useRef<HTMLInputElement>(null);

  const authHeaders: Record<string, string> = token
    ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
    : { "Content-Type": "application/json" };

  const [form, setForm] = useState({
    subject: "", classroom: "", batch: batch || "",
    semester: "", dayOfWeek: "MON", startTime: "09:00", endTime: "10:00",
  });

  // Build byDay map — always initialise ALL keys so .map() never hits undefined
  const byDay = DAYS.reduce<Record<string, TimetableSlot[]>>((acc, d) => {
    acc[d] = slots
      .filter(s => (s.dayOfWeek ?? "").toUpperCase() === d)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    return acc;
  }, {});

  const fetchSlots = async () => {
    setLoading(true);
    try {
      const url = readOnly && batch
        ? `${getApiBase()}/timetable/batch/${encodeURIComponent(batch)}`
        : `${getApiBase()}/timetable/teacher/${teacherId}`;
      const res = await fetch(url, { headers: authHeaders });
      if (!res.ok) throw new Error("Failed to fetch timetable");
      const data = await res.json();
      const all: TimetableSlot[] = Array.isArray(data) ? data : [];
      setSlots(all);
      setTodaySlots(all.filter(s => (s.dayOfWeek ?? "").toUpperCase() === TODAY));
    } catch {
      toast.error("Failed to load timetable");
      setSlots([]);
      setTodaySlots([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (teacherId || batch) fetchSlots();
    else setLoading(false);
  }, [teacherId, batch]);

  // ── Add manual slot ──────────────────────────────────────────────────────
  const handleAdd = async () => {
    if (!form.subject || !form.classroom || !form.batch) {
      toast.error("Subject, classroom, and batch are required");
      return;
    }
    try {
      const res = await fetch(`${getApiBase()}/timetable`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ ...form, teacherId }),
      });
      if (!res.ok) throw new Error("Failed to add slot");
      toast.success("Slot added");
      setShowAdd(false);
      setForm({ subject: "", classroom: "", batch: batch || "", semester: "", dayOfWeek: "MON", startTime: "09:00", endTime: "10:00" });
      fetchSlots();
    } catch {
      toast.error("Failed to add slot");
    }
  };

  // ── Delete slot ──────────────────────────────────────────────────────────
  const handleDelete = async (id: number) => {
    try {
      await fetch(`${getApiBase()}/timetable/${id}`, { method: "DELETE", headers: authHeaders });
      toast.success("Slot deleted");
      fetchSlots();
    } catch {
      toast.error("Failed to delete");
    }
  };

  // ── Import CSV ───────────────────────────────────────────────────────────
  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("teacherId", teacherId);
      const res = await fetch(`${getApiBase()}/timetable/upload`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = await res.json();
      toast.success(`Imported ${data.count ?? data.saved ?? "?"} slots`);
      fetchSlots();
    } catch {
      toast.error("CSV import failed. Check format.");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  // ── Start session from slot ──────────────────────────────────────────────
  const handleStartSession = async (slot: TimetableSlot) => {
    setStartingId(slot.id);
    try {
      const res = await fetch(`${getApiBase()}/timetable/${slot.id}/start-session`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ radiusMeters: 100 }),
      });
      if (!res.ok) throw new Error("Failed to start session");
      const data = await res.json();
      toast.success(`Session started — ${slot.subject}`);
      onSessionStarted?.(data.session ?? data);
    } catch {
      toast.error("Failed to start session");
    } finally {
      setStartingId(null);
    }
  };

  const inputCls = "w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50";

  // Safe getter — always returns an array, never undefined
  const getDaySlots = (day: string): TimetableSlot[] => byDay[day] ?? [];

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-gray-800 flex items-center gap-2 text-lg">
          <Calendar size={18} className="text-blue-600" /> Timetable
          {todaySlots.length > 0 && (
            <Badge className="bg-blue-100 text-blue-700">{todaySlots.length} today</Badge>
          )}
        </h2>
        {!readOnly && (
          <div className="flex gap-2">
            <Button onClick={() => fileRef.current?.click()} variant="outline" size="sm"
              className="gap-1.5" disabled={importing}>
              <Upload size={14} /> {importing ? "Importing..." : "Import CSV"}
            </Button>
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleImportCSV} />
            <Button onClick={() => setShowAdd(v => !v)} size="sm"
              className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
              <Plus size={14} /> Add Slot
            </Button>
            <Button onClick={fetchSlots} variant="outline" size="sm">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </Button>
          </div>
        )}
      </div>

      {/* CSV format hint */}
      {!readOnly && (
        <div className="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5">
          CSV format: <code className="font-mono bg-gray-100 px-1 rounded">
            teacherId, subject, classroom, batch, semester, dayOfWeek, startTime, endTime
          </code>
          &nbsp;· dayOfWeek: MON/TUE/WED/THU/FRI/SAT · time: HH:MM
        </div>
      )}

      {/* Add slot form */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-blue-50 border border-blue-200 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <p className="font-semibold text-blue-800 flex items-center gap-2">
                <Plus size={15} /> Add Timetable Slot
              </p>
              <button onClick={() => setShowAdd(false)} className="p-1 hover:bg-blue-100 rounded-lg">
                <X size={16} className="text-blue-600" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500">Subject *</label>
                <input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                  placeholder="Data Structures" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500">Classroom *</label>
                <input value={form.classroom} onChange={e => setForm(f => ({ ...f, classroom: e.target.value }))}
                  placeholder="Room 301" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500">Batch *</label>
                <input value={form.batch} onChange={e => setForm(f => ({ ...f, batch: e.target.value }))}
                  placeholder="CS-A" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500">Semester</label>
                <input value={form.semester} onChange={e => setForm(f => ({ ...f, semester: e.target.value }))}
                  placeholder="Sem 4" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500">Day</label>
                <select value={form.dayOfWeek} onChange={e => setForm(f => ({ ...f, dayOfWeek: e.target.value }))}
                  className={inputCls}>
                  {DAYS.map(d => <option key={d} value={d}>{DAY_LABELS[d]}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500">Start → End</label>
                <div className="flex gap-2">
                  <input type="time" value={form.startTime}
                    onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} className={inputCls} />
                  <input type="time" value={form.endTime}
                    onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} className={inputCls} />
                </div>
              </div>
            </div>
            <Button onClick={handleAdd} className="w-full bg-blue-600 hover:bg-blue-700 text-white gap-2">
              <Plus size={14} /> Add to Timetable
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Today's classes highlight */}
      {todaySlots.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <CheckCircle2 size={13} /> Today's Classes ({DAY_LABELS[TODAY] ?? TODAY})
          </p>
          <div className="space-y-2">
            {todaySlots.sort((a, b) => a.startTime.localeCompare(b.startTime)).map(slot => (
              <div key={slot.id}
                className="flex items-center justify-between bg-white rounded-xl px-4 py-3 border border-emerald-100">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                    <BookOpen size={14} className="text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-800">{slot.subject}</p>
                    <p className="text-xs text-gray-500 flex items-center gap-2 mt-0.5">
                      <Clock size={10} /> {slot.startTime} – {slot.endTime}
                      <MapPin size={10} /> {slot.classroom}
                      <Users size={10} /> {slot.batch}
                    </p>
                  </div>
                </div>
                {!readOnly && (
                  <Button onClick={() => handleStartSession(slot)} disabled={startingId === slot.id}
                    size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs">
                    <Zap size={12} />
                    {startingId === slot.id ? "Starting..." : "Start Session"}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Day tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 overflow-x-auto">
        {DAYS.map(d => (
          <button key={d} onClick={() => setActiveDay(d)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex-1 ${
              activeDay === d
                ? "bg-white shadow text-blue-600"
                : d === TODAY
                  ? "text-emerald-600 font-black"
                  : "text-gray-500"
            }`}>
            {d}
            {d === TODAY && <span className="ml-1 text-emerald-400">●</span>}
            {getDaySlots(d).length > 0 && (
              <span className="ml-1 text-[10px] bg-blue-100 text-blue-600 px-1 rounded-full">
                {getDaySlots(d).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Slot list for selected day */}
      {loading ? (
        <div className="text-center py-8 text-gray-400 text-sm">Loading timetable...</div>
      ) : getDaySlots(activeDay).length === 0 ? (
        <div className="text-center py-10 text-gray-300">
          <Calendar size={32} className="mx-auto mb-2 opacity-30" />
          <p className="text-sm">No classes on {DAY_LABELS[activeDay] ?? activeDay}</p>
          {!readOnly && (
            <button
              onClick={() => { setForm(f => ({ ...f, dayOfWeek: activeDay })); setShowAdd(true); }}
              className="mt-3 text-xs text-blue-500 hover:underline">
              + Add a class
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {getDaySlots(activeDay).map((slot, i) => (
            <motion.div key={slot.id}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-center justify-between bg-white border border-gray-100 rounded-xl px-4 py-3.5 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-center gap-3">
                <div className="text-center w-14">
                  <p className="text-xs font-black text-blue-600">{slot.startTime}</p>
                  <div className="w-px h-3 bg-gray-200 mx-auto my-0.5" />
                  <p className="text-xs text-gray-400">{slot.endTime}</p>
                </div>
                <div className="w-px h-10 bg-gray-100 rounded-full" />
                <div>
                  <p className="font-semibold text-sm text-gray-800">{slot.subject}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
                    <span className="flex items-center gap-1"><MapPin size={10} /> {slot.classroom}</span>
                    <span className="flex items-center gap-1"><Users size={10} /> {slot.batch}</span>
                    {slot.semester && <span>{slot.semester}</span>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!readOnly && (
                  <>
                    {activeDay === TODAY && (
                      <Button onClick={() => handleStartSession(slot)}
                        disabled={startingId === slot.id} size="sm"
                        className="bg-blue-600 hover:bg-blue-700 text-white gap-1 text-xs">
                        <Zap size={11} />
                        {startingId === slot.id ? "..." : "Start"}
                      </Button>
                    )}
                    <button onClick={() => handleDelete(slot.id)}
                      className="p-1.5 hover:bg-red-50 rounded-lg transition-colors">
                      <Trash2 size={13} className="text-red-400" />
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}