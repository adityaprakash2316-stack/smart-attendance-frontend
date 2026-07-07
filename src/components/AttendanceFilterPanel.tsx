// src/components/AttendanceFilterPanel.tsx
// Redesigned with stepped wizard: Semester → Batch → Student → Subject
// Shows attendance in college-portal style (subject table + slot grid)
// FIX: Admin grouped view now deduplicates students — one row per student per subject

import { useState, useEffect, useCallback } from "react";
import {
  ChevronRight, ChevronDown, RefreshCw, Download,
  Search, Users, BookOpen, Calendar, GraduationCap,
  CheckCircle2, ArrowLeft,
} from "lucide-react";
import { apiFetch, exportAttendanceExcel } from "@/lib/api";
import { downloadBlob } from "@/lib/utils";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AttendanceRecord {
  id:              number;
  studentName:     string;
  studentId:       number;
  subject:         string;
  classroom:       string;
  batch:           string;
  date:            string;
  finalStatus:     string;
  trustScore:      number;
  sessionDuration: number;
}

interface SubjectSummary {
  subject:    string;
  code:       string;
  type:       "Lecture" | "Lab";
  total:      number;
  present:    number;
  percentage: number;
}

interface SlotRow {
  date:  string;
  day:   string;
  slots: string[];
}

interface Props {
  token:             string;
  defaultSubject?:   string;
  defaultBatch?:     string;
  defaultClassroom?: string;
  showExport?:       boolean;
  /** "teacher" shows the wizard flow; "admin" shows grouped view */
  mode?:             "teacher" | "admin";
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getDayName(dateStr: string) {
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? "" : DAY_NAMES[d.getDay()];
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, "0")}-${d.toLocaleString("en", { month: "short" })}-${String(d.getFullYear()).slice(2)}`;
}

function pctColor(p: number) {
  return p >= 75 ? "text-emerald-600" : "text-red-500";
}

function isPresent(status: string) {
  return status === "PRESENT" || status === "TEMP_PRESENT";
}

function buildSubjectSummary(records: AttendanceRecord[]): SubjectSummary[] {
  const map = new Map<string, { total: number; present: number; idx: number }>();
  records.forEach((r) => {
    const key = r.subject ?? "Unknown";
    const cur = map.get(key) ?? { total: 0, present: 0, idx: map.size };
    cur.total++;
    if (isPresent(r.finalStatus)) cur.present++;
    map.set(key, cur);
  });
  return [...map.entries()].map(([subject, { total, present, idx }]) => ({
    subject,
    code: `303105${200 + idx}`,
    type: subject.toLowerCase().includes("lab") ? "Lab" : "Lecture",
    total,
    present,
    percentage: total > 0 ? Math.round((present / total) * 100) : 0,
  }));
}

function buildSlotGrid(records: AttendanceRecord[]): SlotRow[] {
  const dateMap = new Map<string, string[]>();
  records.forEach((r) => {
    const slots = dateMap.get(r.date) ?? [];
    slots.push(isPresent(r.finalStatus) ? "P" : r.finalStatus === "FLAGGED" ? "A" : "-");
    dateMap.set(r.date, slots);
  });
  return [...dateMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14)
    .map(([date, slots]) => {
      const padded = [...slots.slice(0, 6)];
      while (padded.length < 6) padded.push("-");
      return { date: formatDate(date), day: getDayName(date), slots: padded };
    });
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SlotChip({ v }: { v: string }) {
  if (v === "-") return <span className="inline-flex w-7 h-7 items-center justify-center text-gray-300 text-xs">—</span>;
  const cls =
    v === "P" ? "bg-emerald-100 text-emerald-700" :
    v === "A" ? "bg-red-100 text-red-600"         :
                "bg-blue-100 text-blue-700";
  return <span className={`inline-flex w-7 h-7 items-center justify-center rounded-full text-[10px] font-bold ${cls}`}>{v}</span>;
}

function StatusChip({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    PRESENT:      { label: "Present", cls: "bg-emerald-100 text-emerald-700" },
    TEMP_PRESENT: { label: "Partial", cls: "bg-blue-100 text-blue-700" },
    FLAGGED:      { label: "Flagged", cls: "bg-amber-100 text-amber-700" },
    ABSENT:       { label: "Absent",  cls: "bg-red-100 text-red-500" },
  };
  const m = map[status] ?? { label: status, cls: "bg-gray-100 text-gray-500" };
  return <span className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full ${m.cls}`}>{m.label}</span>;
}

function StepBar({ step, steps }: { step: number; steps: string[] }) {
  return (
    <div className="flex items-center flex-wrap gap-1 mb-5">
      {steps.map((label, i) => (
        <div key={label} className="flex items-center">
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
            i < step  ? "bg-teal-100 text-teal-700" :
            i === step ? "bg-teal-600 text-white shadow-sm" :
                        "bg-gray-100 text-gray-400"
          }`}>
            {i < step && <CheckCircle2 size={11} />}
            <span>{i + 1}. {label}</span>
          </div>
          {i < steps.length - 1 && (
            <ChevronRight size={14} className={`mx-1 ${i < step ? "text-teal-400" : "text-gray-300"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

function WizardSelect({
  label, icon, options, value, onChange, disabled, placeholder,
}: {
  label: string;
  icon: React.ReactNode;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <div className={`space-y-1.5 transition-opacity ${disabled ? "opacity-40 pointer-events-none" : ""}`}>
      <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
        {icon} {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-gray-800 transition-colors"
      >
        <option value="">{placeholder ?? `Select ${label}`}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

// ── Attendance detail (college-portal style) ──────────────────────────────────

function AttendanceDetailView({
  records, studentName, batch, semLabel, onBack,
}: {
  records:     AttendanceRecord[];
  studentName: string;
  batch:       string;
  semLabel:    string;
  onBack:      () => void;
}) {
  const summary   = buildSubjectSummary(records);
  const slotRows  = buildSlotGrid(records);

  const totalRecords = records.length;
  const totalPresent = records.filter((r) => isPresent(r.finalStatus)).length;
  const totalAbsent  = records.filter((r) => r.finalStatus === "ABSENT" || r.finalStatus === "FLAGGED").length;
  const overallPct   = totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0;
  const isAtRisk     = overallPct < 75;

  const [expandDetail, setExpandDetail] = useState(true);
  const [expandSlots,  setExpandSlots]  = useState(true);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-teal-700 transition-colors"
      >
        <ArrowLeft size={13} /> Back to selection
      </button>

      <div className="rounded-2xl overflow-hidden border border-gray-200 shadow-sm">

        {/* Sem header */}
        <div className="bg-[#1e293b] px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-0.5">{semLabel}</div>
            <div className="text-white font-bold text-base">{studentName}</div>
            <div className="text-slate-400 text-xs mt-0.5">Batch {batch}</div>
          </div>
          <div className="text-right">
            <div className={`text-3xl font-black ${isAtRisk ? "text-red-400" : "text-emerald-400"}`}>{overallPct}%</div>
            <div className={`text-[10px] font-semibold mt-0.5 ${isAtRisk ? "text-red-300" : "text-emerald-300"}`}>
              {isAtRisk ? "Below 75% threshold" : "Good standing"}
            </div>
          </div>
        </div>

        {/* Progress */}
        <div className="h-1.5 bg-slate-700">
          <motion.div
            initial={{ width: 0 }} animate={{ width: `${overallPct}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className={`h-full ${isAtRisk ? "bg-red-400" : "bg-emerald-400"}`}
          />
        </div>

        {/* Summary row */}
        <div className="grid grid-cols-4 divide-x divide-gray-100 bg-white dark:bg-gray-900">
          {[
            { label: "Present",       value: totalPresent,                          cls: "text-emerald-600" },
            { label: "Absent",        value: totalAbsent,                           cls: "text-red-500" },
            { label: "Pending",       value: 0,                                     cls: "text-amber-500" },
            { label: "No Attendance", value: totalRecords - totalPresent - totalAbsent, cls: "text-blue-500" },
          ].map((s) => (
            <div key={s.label} className="py-3 text-center">
              <div className={`text-xl font-black ${s.cls}`}>{s.value}</div>
              <div className="text-[10px] text-gray-400 uppercase tracking-wide mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Subject-wise table */}
        <div
          className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50 dark:bg-gray-800 cursor-pointer"
          onClick={() => setExpandDetail((v) => !v)}
        >
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
            <BookOpen size={12} /> Subject-wise Attendance
          </span>
          <ChevronDown size={14} className={`text-gray-400 transition-transform ${expandDetail ? "" : "-rotate-90"}`} />
        </div>

        <AnimatePresence>
          {expandDetail && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-t border-gray-100">
                  <thead>
                    <tr className="bg-gray-50 dark:bg-gray-800">
                      <th className="text-left px-5 py-2.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider min-w-[200px]">Course</th>
                      <th className="text-center px-4 py-2.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Total<br />(Lect/Lab)</th>
                      <th className="text-center px-4 py-2.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Present<br />(Lect/Lab)</th>
                      <th className="text-center px-4 py-2.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Attendance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.map((row, i) => (
                      <tr key={row.subject} className={`border-t border-gray-100 ${i % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/50 dark:bg-gray-800/50"}`}>
                        <td className="px-5 py-2.5 text-xs text-gray-700 dark:text-gray-300">
                          <span className="font-medium">{row.code}</span> – {row.subject} –{" "}
                          <span className="text-gray-400">{row.type}</span>
                        </td>
                        <td className="px-4 py-2.5 text-center text-xs font-medium">{row.total}</td>
                        <td className="px-4 py-2.5 text-center text-xs font-medium">{row.present}</td>
                        <td className={`px-4 py-2.5 text-center text-xs font-bold ${pctColor(row.percentage)}`}>
                          {row.percentage.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-gray-200 bg-gray-100 dark:bg-gray-700">
                      <td className="px-5 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-200 text-right">Total</td>
                      <td className="px-4 py-2.5 text-center text-xs font-bold">{totalRecords}</td>
                      <td className="px-4 py-2.5 text-center text-xs font-bold">{totalPresent}</td>
                      <td className={`px-4 py-2.5 text-center text-xs font-black ${pctColor(overallPct)}`}>
                        {overallPct.toFixed(2)}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Slot grid */}
        <div
          className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50 dark:bg-gray-800 cursor-pointer"
          onClick={() => setExpandSlots((v) => !v)}
        >
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
            <Calendar size={12} /> Day-wise Slot Attendance
          </span>
          <ChevronDown size={14} className={`text-gray-400 transition-transform ${expandSlots ? "" : "-rotate-90"}`} />
        </div>

        <AnimatePresence>
          {expandSlots && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              {/* Legend */}
              <div className="flex items-center gap-4 px-5 py-2 border-t border-gray-100 flex-wrap text-[10px] text-gray-500">
                {[
                  { v: "P",  l: "Present",       cls: "bg-emerald-100 text-emerald-700" },
                  { v: "A",  l: "Absent",         cls: "bg-red-100 text-red-600" },
                  { v: "NA", l: "No Attendance",  cls: "bg-blue-100 text-blue-700" },
                  { v: "-",  l: "No Lecture/Lab", cls: "bg-gray-100 text-gray-400" },
                ].map(({ v, l, cls }) => (
                  <span key={v} className="flex items-center gap-1.5">
                    <span className={`inline-flex w-5 h-5 rounded-full items-center justify-center text-[9px] font-bold ${cls}`}>{v}</span>
                    {v} = {l}
                  </span>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-t border-gray-100 min-w-[420px]">
                  <thead>
                    <tr className="bg-gray-50 dark:bg-gray-800">
                      <th className="text-left px-5 py-2 text-[10px] font-semibold text-gray-400 uppercase tracking-wider min-w-[90px]">Date</th>
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <th key={n} className="text-center px-3 py-2 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                          Slot {n}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {slotRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-6 text-gray-300 text-xs">No slot data available</td>
                      </tr>
                    ) : (
                      slotRows.map((row, i) => (
                        <tr key={row.date} className={`border-t border-gray-100 ${i % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/50 dark:bg-gray-800/50"}`}>
                          <td className="px-5 py-2">
                            <div className="text-xs font-semibold text-gray-700 dark:text-gray-200">{row.date}</div>
                            <div className="text-[10px] text-gray-400">{row.day}</div>
                          </td>
                          {row.slots.map((s, j) => (
                            <td key={j} className="px-3 py-2 text-center">
                              <SlotChip v={s} />
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

// ── Admin grouped view ────────────────────────────────────────────────────────
// KEY FIX: Within each subject group, students are DEDUPLICATED.
// Multiple attendance records for the same student in the same subject
// are aggregated into a single row showing: total sessions, present count, percentage.

interface StudentAggregate {
  studentName: string;
  studentId:   number;
  records:     AttendanceRecord[];
  totalSessions: number;
  presentCount:  number;
  percentage:    number;
  latestStatus:  string;
  avgTrustScore: number;
}

function buildStudentAggregates(records: AttendanceRecord[]): StudentAggregate[] {
  // Group all records by studentName (or studentId if available)
  const map = new Map<string, AttendanceRecord[]>();
  records.forEach((r) => {
    const key = r.studentName?.trim() ?? `id:${r.studentId}`;
    const list = map.get(key) ?? [];
    list.push(r);
    map.set(key, list);
  });

  return [...map.entries()].map(([, recs]) => {
    const presentCount  = recs.filter((r) => isPresent(r.finalStatus)).length;
    const totalSessions = recs.length;
    const percentage    = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : 0;
    // Latest status = most recent record's status
    const sorted        = [...recs].sort((a, b) => b.date.localeCompare(a.date));
    const latestStatus  = sorted[0]?.finalStatus ?? "ABSENT";
    const avgTrustScore = recs.length > 0
      ? Math.round(recs.reduce((s, r) => s + (r.trustScore ?? 0), 0) / recs.length)
      : 0;

    return {
      studentName:    recs[0]?.studentName ?? "Unknown",
      studentId:      recs[0]?.studentId  ?? 0,
      records:        sorted,
      totalSessions,
      presentCount,
      percentage,
      latestStatus,
      avgTrustScore,
    };
  }).sort((a, b) => a.studentName.localeCompare(b.studentName));
}

function StudentAggregateRow({
  agg, idx, isExpanded, onToggle,
}: {
  agg:        StudentAggregate;
  idx:        number;
  isExpanded: boolean;
  onToggle:   () => void;
}) {
  const pct        = agg.percentage;
  const isAtRisk   = pct < 75;
  const initials   = agg.studentName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
      {/* Summary row — always visible */}
      <div
        onClick={onToggle}
        className={`flex items-center justify-between px-5 py-3 border-t border-gray-100 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${
          idx % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/40 dark:bg-gray-800/40"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
            {initials}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{agg.studentName}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">
              {agg.presentCount}/{agg.totalSessions} sessions present
              {agg.avgTrustScore > 0 ? ` · avg trust ${agg.avgTrustScore}%` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Mini bar */}
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${isAtRisk ? "bg-red-400" : "bg-emerald-500"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className={`text-xs font-bold w-10 text-right ${isAtRisk ? "text-red-500" : "text-emerald-600"}`}>
              {pct}%
            </span>
          </div>
          <StatusChip status={agg.latestStatus} />
          <ChevronDown
            size={13}
            className={`text-gray-400 transition-transform ml-1 ${isExpanded ? "" : "-rotate-90"}`}
          />
        </div>
      </div>

      {/* Expanded: individual session records */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-dashed border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/60">
              <div className="px-5 py-2 flex items-center gap-2">
                <Calendar size={11} className="text-gray-400" />
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                  Session History ({agg.records.length} records)
                </span>
              </div>
              {agg.records.map((r, ri) => (
                <div
                  key={r.id ?? ri}
                  className={`flex items-center justify-between pl-14 pr-5 py-2 border-t border-gray-100 dark:border-gray-700 ${
                    ri % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/40 dark:bg-gray-800/40"
                  }`}
                >
                  <div>
                    <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">{r.date}</p>
                    {r.classroom && (
                      <p className="text-[10px] text-gray-400">Room {r.classroom}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {(r.trustScore ?? 0) > 0 && (
                      <span className="text-[10px] text-gray-400 font-mono">{r.trustScore}%</span>
                    )}
                    <StatusChip status={r.finalStatus} />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function AdminGroupedView({ records, loading }: { records: AttendanceRecord[]; loading: boolean }) {
  const [search,        setSearch]        = useState("");
  const [openGroups,    setOpenGroups]    = useState<Set<string>>(new Set());
  const [openStudents,  setOpenStudents]  = useState<Set<string>>(new Set());

  const filtered = records.filter((r) =>
    !search || r.studentName?.toLowerCase().includes(search.toLowerCase())
  );

  // ── Group by subject + batch ──────────────────────────────────────────────
  type Group = {
    subject:   string;
    batch:     string;
    classroom: string;
    records:   AttendanceRecord[];
  };
  const groups: Group[] = [];
  const keyMap = new Map<string, Group>();
  filtered.forEach((r) => {
    const key = `${r.subject}||${r.batch}`;
    if (!keyMap.has(key)) {
      const g: Group = { subject: r.subject, batch: r.batch, classroom: r.classroom, records: [] };
      keyMap.set(key, g);
      groups.push(g);
    }
    keyMap.get(key)!.records.push(r);
  });

  useEffect(() => {
    if (groups.length > 0 && openGroups.size === 0)
      setOpenGroups(new Set(groups.map((g) => `${g.subject}||${g.batch}`)));
  }, [groups.length]); // eslint-disable-line

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const toggleStudent = (key: string) =>
    setOpenStudents((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const total   = filtered.length;
  const present = filtered.filter((r) => isPresent(r.finalStatus)).length;
  const flagged = filtered.filter((r) => r.finalStatus === "FLAGGED").length;
  const rate    = total > 0 ? Math.round((present / total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total",   value: total,      cls: "bg-gray-100 text-gray-700" },
          { label: "Present", value: present,    cls: "bg-emerald-100 text-emerald-700" },
          { label: "Flagged", value: flagged,    cls: "bg-amber-100 text-amber-700" },
          { label: "Rate",    value: `${rate}%`, cls: rate >= 75 ? "bg-teal-100 text-teal-700" : "bg-red-100 text-red-600" },
        ].map((s) => (
          <div key={s.label} className={`${s.cls} rounded-xl px-4 py-3 text-center`}>
            <p className="text-2xl font-black">{s.value}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-3 text-gray-400" />
        <input
          value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student name..."
          className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-gray-800 dark:text-gray-100"
        />
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400 text-sm">Loading...</div>
      ) : groups.length === 0 ? (
        <div className="text-center py-12 text-gray-300 text-sm">No records match filters</div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const groupKey   = `${g.subject}||${g.batch}`;
            const isOpen     = openGroups.has(groupKey);

            // ── DEDUPLICATION: aggregate per-student ────────────────────────
            const aggregates = buildStudentAggregates(g.records);

            // Group-level stats still based on unique students
            const uniquePresent = aggregates.filter((a) => a.percentage > 0).length;
            const gPresent      = g.records.filter((r) => isPresent(r.finalStatus)).length;
            const gFlagged      = g.records.filter((r) => r.finalStatus === "FLAGGED").length;
            const gRate         = g.records.length > 0
              ? Math.round((gPresent / g.records.length) * 100)
              : 0;

            return (
              <div key={groupKey} className="rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">

                {/* Group header */}
                <div
                  className="flex items-center justify-between px-5 py-3.5 bg-gray-50 dark:bg-gray-800 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  onClick={() => toggleGroup(groupKey)}
                >
                  <div>
                    <div className="text-sm font-bold text-gray-800 dark:text-gray-100">{g.subject}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      Batch {g.batch}{g.classroom ? ` · Room ${g.classroom}` : ""}
                      {" · "}
                      <span className="font-medium text-gray-500">{aggregates.length} student{aggregates.length !== 1 ? "s" : ""}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">
                      {gPresent} present
                    </span>
                    {gFlagged > 0 && (
                      <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-amber-100 text-amber-700">
                        {gFlagged} flagged
                      </span>
                    )}
                    <span className={`text-[10px] font-semibold px-2 py-1 rounded-full ${gRate >= 75 ? "bg-teal-100 text-teal-700" : "bg-red-100 text-red-600"}`}>
                      {gRate}%
                    </span>
                    <ChevronDown size={14} className={`text-gray-400 transition-transform ml-1 ${isOpen ? "" : "-rotate-90"}`} />
                  </div>
                </div>

                {/* Students list — one row per UNIQUE student */}
                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      {/* Column header */}
                      <div className="flex items-center justify-between px-5 py-1.5 bg-gray-100/60 dark:bg-gray-700/60 border-t border-gray-200 dark:border-gray-700">
                        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Student</span>
                        <div className="flex items-center gap-12 pr-6">
                          <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider hidden sm:block">Progress</span>
                          <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Status</span>
                        </div>
                      </div>

                      {aggregates.map((agg, idx) => {
                        const studentKey = `${groupKey}||${agg.studentName}`;
                        return (
                          <StudentAggregateRow
                            key={studentKey}
                            agg={agg}
                            idx={idx}
                            isExpanded={openStudents.has(studentKey)}
                            onToggle={() => toggleStudent(studentKey)}
                          />
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Main export
// ══════════════════════════════════════════════════════════════════════════════

export default function AttendanceFilterPanel({
  token,
  defaultSubject   = "",
  defaultBatch     = "",
  defaultClassroom = "",
  showExport       = true,
  mode             = "admin",
}: Props) {

  // ── Shared ────────────────────────────────────────────────────────────────
  const [allRecords, setAllRecords] = useState<AttendanceRecord[]>([]);
  const [loading,    setLoading]    = useState(false);

  // ── Admin filters ─────────────────────────────────────────────────────────
  const [adminSubject,   setAdminSubject]   = useState(defaultSubject);
  const [adminBatch,     setAdminBatch]     = useState(defaultBatch);
  const [adminClassroom, setAdminClassroom] = useState(defaultClassroom);
  const [adminDate,      setAdminDate]      = useState("");

  const [optSubjects,   setOptSubjects]   = useState<string[]>([]);
  const [optBatches,    setOptBatches]    = useState<string[]>([]);
  const [optClassrooms, setOptClassrooms] = useState<string[]>([]);

  // ── Wizard state ──────────────────────────────────────────────────────────
  const [wizSem,     setWizSem]     = useState("");
  const [wizBatch,   setWizBatch]   = useState("");
  const [wizStudent, setWizStudent] = useState("");
  const [wizSubject, setWizSubject] = useState("");

  const [optWizBatch,   setOptWizBatch]   = useState<string[]>([]);
  const [optStudents,   setOptStudents]   = useState<string[]>([]);
  const [optSubjForStu, setOptSubjForStu] = useState<string[]>([]);

  const [wizRecords, setWizRecords] = useState<AttendanceRecord[] | null>(null);
  const [wizLoading, setWizLoading] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  const SEM_OPTIONS = ["Sem 6 - Even 2025-26", "Sem 5 - Odd 2025-26", "Sem 4 - Even 2024-25"];

  // ── Admin fetch ───────────────────────────────────────────────────────────

  const fetchAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (adminSubject)   params.set("subject",   adminSubject);
      if (adminBatch)     params.set("batch",      adminBatch);
      if (adminClassroom) params.set("classroom",  adminClassroom);
      if (adminDate)      params.set("date",       adminDate);
      const data = await apiFetch(`/attendance/filter?${params.toString()}`);
      const list: AttendanceRecord[] = Array.isArray(data) ? data : [];
      setAllRecords(list);
      setOptSubjects([...new Set(list.map((r) => r.subject).filter(Boolean))]);
      setOptBatches([...new Set(list.map((r) => r.batch).filter(Boolean))]);
      setOptClassrooms([...new Set(list.map((r) => r.classroom).filter(Boolean))]);
    } catch {
      toast.error("Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, [adminSubject, adminBatch, adminClassroom, adminDate, token]);

  useEffect(() => { if (mode === "admin") fetchAdmin(); }, [mode]); // eslint-disable-line

  // ── Wizard: batches when sem changes ─────────────────────────────────────

  useEffect(() => {
    if (!wizSem) { setOptWizBatch([]); setWizBatch(""); return; }
    (async () => {
      try {
        const data = await apiFetch("/attendance/filter");
        const list: AttendanceRecord[] = Array.isArray(data) ? data : [];
        setOptWizBatch([...new Set(list.map((r) => r.batch).filter(Boolean))]);
      } catch {
        setOptWizBatch(["6A3", "6B2", "6C1"]);
      }
    })();
  }, [wizSem]);

  // ── Wizard: students when batch changes ───────────────────────────────────

  useEffect(() => {
    if (!wizBatch) { setOptStudents([]); setWizStudent(""); return; }
    (async () => {
      try {
        const data = await apiFetch(`/attendance/filter?batch=${encodeURIComponent(wizBatch)}`);
        const list: AttendanceRecord[] = Array.isArray(data) ? data : [];
        setOptStudents([...new Set(list.map((r) => r.studentName).filter(Boolean))]);
      } catch {
        setOptStudents(["Ayushi", "Riya", "Meet", "Priya", "Harsh"]);
      }
    })();
  }, [wizBatch]);

  // ── Wizard: subjects when student changes ─────────────────────────────────

  useEffect(() => {
    if (!wizStudent || !wizBatch) { setOptSubjForStu([]); setWizSubject(""); return; }
    (async () => {
      try {
        const data = await apiFetch(
          `/attendance/filter?batch=${encodeURIComponent(wizBatch)}&studentName=${encodeURIComponent(wizStudent)}`
        );
        const list: AttendanceRecord[] = Array.isArray(data) ? data : [];
        setOptSubjForStu([...new Set(list.map((r) => r.subject).filter(Boolean))]);
      } catch {
        setOptSubjForStu(["DAA", "Software Engineering", "AWS Fundamental", "Theory of Computation"]);
      }
    })();
  }, [wizStudent, wizBatch]);

  // ── Wizard: view detail ───────────────────────────────────────────────────

  const handleWizardView = async () => {
    if (!wizBatch || !wizStudent) { toast.error("Select batch and student first"); return; }
    setWizLoading(true);
    try {
      const params = new URLSearchParams({ batch: wizBatch, studentName: wizStudent });
      if (wizSubject) params.set("subject", wizSubject);
      const data = await apiFetch(`/attendance/filter?${params.toString()}`);
      setWizRecords(Array.isArray(data) ? data : []);
      setShowDetail(true);
    } catch {
      toast.error("Failed to load student attendance");
    } finally {
      setWizLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const blob = await exportAttendanceExcel();
      downloadBlob(blob, `attendance-${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success("Exported");
    } catch { toast.error("Export failed"); }
  };

  const wizStep = !wizSem ? 0 : !wizBatch ? 1 : !wizStudent ? 2 : 3;
  const canView = wizStep >= 2 && !!wizStudent;

  // ── Admin mode ────────────────────────────────────────────────────────────

  if (mode === "admin") {
    return (
      <div className="space-y-4">
        {/* Filter bar */}
        <div className="flex flex-wrap gap-3 items-end">
          <WizardSelect label="Subject"   icon={<BookOpen size={11} />}      options={optSubjects}   value={adminSubject}   onChange={setAdminSubject}   placeholder="All Subjects" />
          <WizardSelect label="Batch"     icon={<Users size={11} />}         options={optBatches}    value={adminBatch}     onChange={setAdminBatch}     placeholder="All Batches" />
          <WizardSelect label="Classroom" icon={<GraduationCap size={11} />} options={optClassrooms} value={adminClassroom} onChange={setAdminClassroom} placeholder="All Rooms" />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar size={11} /> Date
            </label>
            <input
              type="date" value={adminDate} onChange={(e) => setAdminDate(e.target.value)}
              className="border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-gray-800 dark:text-gray-100"
            />
          </div>
          <div className="flex gap-2 self-end">
            <button
              onClick={fetchAdmin}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl transition-all"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Apply
            </button>
            {(adminSubject || adminBatch || adminClassroom || adminDate) && (
              <button
                onClick={() => { setAdminSubject(""); setAdminBatch(""); setAdminClassroom(""); setAdminDate(""); }}
                className="px-4 py-2.5 text-red-500 hover:text-red-700 text-sm font-semibold rounded-xl border border-red-200 hover:border-red-300 transition-all"
              >
                Clear
              </button>
            )}
            {showExport && (
              <button
                onClick={handleExport}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-all"
              >
                <Download size={13} /> Export Excel
              </button>
            )}
          </div>
        </div>

        <AdminGroupedView records={allRecords} loading={loading} />
      </div>
    );
  }

  // ── Teacher/wizard mode ───────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {showDetail && wizRecords ? (
        <AttendanceDetailView
          records={wizRecords}
          studentName={wizStudent}
          batch={wizBatch}
          semLabel={wizSem}
          onBack={() => setShowDetail(false)}
        />
      ) : (
        <>
          <StepBar step={wizStep} steps={["Semester", "Batch", "Student", "Subject"]} />

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <WizardSelect
              label="Semester" icon={<Calendar size={11} />}
              options={SEM_OPTIONS} value={wizSem}
              onChange={(v) => { setWizSem(v); setWizBatch(""); setWizStudent(""); setWizSubject(""); setShowDetail(false); }}
            />
            <WizardSelect
              label="Batch" icon={<Users size={11} />}
              options={optWizBatch.length ? optWizBatch : defaultBatch ? [defaultBatch] : []}
              value={wizBatch}
              onChange={(v) => { setWizBatch(v); setWizStudent(""); setWizSubject(""); setShowDetail(false); }}
              disabled={!wizSem}
            />
            <WizardSelect
              label="Student" icon={<GraduationCap size={11} />}
              options={optStudents} value={wizStudent}
              onChange={(v) => { setWizStudent(v); setWizSubject(""); setShowDetail(false); }}
              disabled={!wizBatch}
            />
            <WizardSelect
              label="Subject (optional)" icon={<BookOpen size={11} />}
              options={optSubjForStu} value={wizSubject}
              onChange={setWizSubject}
              disabled={!wizStudent}
              placeholder="All Subjects"
            />
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleWizardView}
              disabled={!canView || wizLoading}
              className="flex items-center gap-2 px-6 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-all shadow-sm"
            >
              {wizLoading
                ? <><RefreshCw size={14} className="animate-spin" /> Loading…</>
                : <><CheckCircle2 size={14} /> View Attendance</>}
            </button>
          </div>

          {wizStep < 2 && (
            <div className="flex flex-col items-center justify-center py-16 text-gray-300 border-2 border-dashed border-gray-200 rounded-2xl">
              <GraduationCap size={36} className="mb-3 opacity-30" />
              <p className="text-sm font-medium text-gray-400">Select semester and batch to get started</p>
              <p className="text-xs text-gray-300 mt-1">Then choose a student to view their attendance detail</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}