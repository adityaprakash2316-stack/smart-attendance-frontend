// src/components/StudentAttendanceView.tsx

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen, Calendar, ChevronDown,
  Download, AlertTriangle, CheckCircle2,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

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

interface Props {
  attendanceHistory: AttendanceRecord[];
  subjectSummary:    SubjectSummary[];
  studentName:       string;
  studentBatch:      string;
  onExportCSV:       () => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function fmt(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, "0")}-${d.toLocaleString("en", { month: "short" })}-${String(d.getFullYear()).slice(2)}`;
}

function dayAbbr(dateStr: string) {
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? "" : DAY_ABBR[d.getDay()];
}

function isPresent(s?: string) {
  return s === "PRESENT" || s === "TEMP_PRESENT";
}

function resolveStatus(r: AttendanceRecord) {
  return r.finalStatus || r.status || "ABSENT";
}

// ── Slot grid builder ─────────────────────────────────────────────────────────

interface SlotRow {
  rawDate: string;
  fmtDate: string;
  day:     string;
  slots:   Array<"P" | "A" | "NA" | "-">;
  allPresent: boolean;
  anyPresent: boolean;
}

function buildSlotRows(records: AttendanceRecord[]): SlotRow[] {
  const dateMap = new Map<string, AttendanceRecord[]>();
  records.forEach((r) => {
    const list = dateMap.get(r.date) ?? [];
    list.push(r);
    dateMap.set(r.date, list);
  });

  return [...dateMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([rawDate, recs]) => {
      const statuses = recs.map((r) => {
        const s = resolveStatus(r);
        if (isPresent(s)) return "P" as const;
        if (s === "FLAGGED" || s === "ABSENT") return "A" as const;
        return "NA" as const;
      });

      const slots: Array<"P" | "A" | "NA" | "-"> = [...statuses.slice(0, 6)];
      while (slots.length < 6) slots.push("-");

      const nonEmpty   = slots.filter((s) => s !== "-");
      const allPresent = nonEmpty.length > 0 && nonEmpty.every((s) => s === "P");
      const anyPresent = nonEmpty.some((s) => s === "P");

      return { rawDate, fmtDate: fmt(rawDate), day: dayAbbr(rawDate), slots, allPresent, anyPresent };
    });
}

function subjectCode(idx: number) {
  return `303105${200 + idx}`;
}

// ── SlotCell ──────────────────────────────────────────────────────────────────

function SlotCell({ v }: { v: "P" | "A" | "NA" | "-" }) {
  if (v === "-") {
    return (
      <td className="px-2 py-2.5 text-center">
        <span className="text-gray-300 text-sm font-medium">–</span>
      </td>
    );
  }

  const cfg = {
    P:  { bg: "bg-emerald-50",  text: "text-emerald-600", border: "border-emerald-200" },
    A:  { bg: "bg-red-50",      text: "text-red-500",     border: "border-red-200"     },
    NA: { bg: "bg-blue-50",     text: "text-blue-500",    border: "border-blue-200"    },
  }[v];

  return (
    <td className={`px-2 py-2.5 text-center ${cfg.bg}`}>
      <span className={`inline-flex w-8 h-8 items-center justify-center rounded-full border ${cfg.border} ${cfg.text} text-xs font-bold`}>
        {v}
      </span>
    </td>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Main component
// ══════════════════════════════════════════════════════════════════════════════

export default function StudentAttendanceView({
  attendanceHistory,
  subjectSummary,
  studentName,
  studentBatch,
  onExportCSV,
}: Props) {

  const [subjectOpen, setSubjectOpen] = useState(true);
  const [slotOpen,    setSlotOpen]    = useState(true);

  // ── Derived totals ────────────────────────────────────────────────────────
  const totalSessions = subjectSummary.reduce((s, r) => s + r.totalSessions, 0);
  const totalPresent  = subjectSummary.reduce((s, r) => s + r.presentCount,  0);
  const overallPct    = totalSessions > 0
    ? ((totalPresent / totalSessions) * 100).toFixed(2)
    : "0.00";
  const overallNum    = parseFloat(overallPct);
  const isAtRisk      = overallNum < 75;

  const totalAbsent = attendanceHistory.filter(
    (r) => resolveStatus(r) === "ABSENT" || resolveStatus(r) === "FLAGGED"
  ).length;
  const totalNA = attendanceHistory.filter(
    (r) =>
      resolveStatus(r) !== "PRESENT" &&
      resolveStatus(r) !== "TEMP_PRESENT" &&
      resolveStatus(r) !== "ABSENT" &&
      resolveStatus(r) !== "FLAGGED"
  ).length;

  const slotRows = useMemo(() => buildSlotRows(attendanceHistory), [attendanceHistory]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">

      {/* ── College portal card ─────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">

        {/* Header bar */}
        <div className="bg-[#1a1a2e] px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                Sem 6 · Even 2025-26
              </span>
            </div>
            <div className="text-white font-bold text-base leading-tight">{studentName}</div>
            {studentBatch && (
              <div className="text-slate-400 text-xs mt-0.5">Batch {studentBatch}</div>
            )}
          </div>
          <div className="text-right flex-shrink-0">
            <div className={`text-3xl font-black tabular-nums ${isAtRisk ? "text-red-400" : "text-emerald-400"}`}>
              {overallPct}%
            </div>
            <div className={`text-[10px] font-semibold mt-0.5 ${isAtRisk ? "text-red-300" : "text-emerald-300"}`}>
              {isAtRisk ? "Below 75% threshold" : "Good standing"}
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1.5 bg-[#0f0f1a]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(overallNum, 100)}%` }}
            transition={{ duration: 0.9, ease: "easeOut" }}
            className={`h-full ${isAtRisk ? "bg-red-500" : "bg-emerald-400"}`}
          />
          <div className="relative h-0">
            <div className="absolute top-[-6px] left-[75%] w-0.5 h-3 bg-white/30" />
          </div>
        </div>

        {/* Summary stats row */}
        <div className="grid grid-cols-4 divide-x divide-gray-100 border-b border-gray-100">
          {[
            { label: "Present",       value: totalPresent, cls: "text-emerald-600" },
            { label: "Absent",        value: totalAbsent,  cls: "text-red-500"     },
            { label: "Pending",       value: 0,            cls: "text-amber-500"   },
            { label: "No Attendance", value: totalNA,      cls: "text-blue-500"    },
          ].map((s) => (
            <div key={s.label} className="py-3 text-center bg-white">
              <div className={`text-xl font-black ${s.cls}`}>{s.value}</div>
              <div className="text-[9px] text-gray-400 uppercase tracking-wide mt-0.5 leading-tight">
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* ── SUBJECT-WISE TABLE ──────────────────────────────────────────── */}
        {/* FIX: plain <button> with no children buttons inside */}
        <button
          className="w-full flex items-center justify-between px-5 py-3 bg-gray-50 hover:bg-gray-100 transition-colors border-b border-gray-100"
          onClick={() => setSubjectOpen((v) => !v)}
        >
          <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
            <BookOpen size={12} /> Subject-wise Attendance
          </span>
          <ChevronDown
            size={14}
            className={`text-gray-400 transition-transform duration-200 ${subjectOpen ? "" : "-rotate-90"}`}
          />
        </button>

        <AnimatePresence>
          {subjectOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[520px]">
                  <thead>
                    <tr className="bg-gray-100 border-b border-gray-200">
                      <th className="text-left px-5 py-2.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                        Course
                      </th>
                      <th className="text-center px-4 py-2.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                        Total<br /><span className="text-[9px] font-normal normal-case">(Lect/Lab)</span>
                      </th>
                      <th className="text-center px-4 py-2.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                        Present<br /><span className="text-[9px] font-normal normal-case">(Lect/Lab)</span>
                      </th>
                      <th className="text-center px-4 py-2.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                        Attendance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjectSummary.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center py-8 text-gray-300 text-sm">
                          No subject records yet
                        </td>
                      </tr>
                    ) : (
                      subjectSummary.map((row, i) => {
                        const pct    = row.percentage;
                        const atRisk = pct < 75;
                        const isLab  = row.subject.toLowerCase().includes("lab");
                        return (
                          <tr
                            key={row.subject}
                            className={`border-b border-gray-100 ${i % 2 === 0 ? "bg-white" : "bg-gray-50/50"}`}
                          >
                            <td className="px-5 py-2.5">
                              <span className="text-xs font-semibold text-gray-500 mr-1.5">
                                {subjectCode(i)}
                              </span>
                              <span className="text-xs text-gray-700 font-medium">
                                {row.subject}
                              </span>
                              <span className="text-[10px] text-gray-400 ml-1.5">
                                – {isLab ? "Lab" : "Lecture"}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center text-xs font-semibold text-gray-700">
                              {row.totalSessions}
                            </td>
                            <td className="px-4 py-2.5 text-center text-xs font-semibold text-gray-700">
                              {row.presentCount}
                            </td>
                            <td className={`px-4 py-2.5 text-center text-xs font-black ${atRisk ? "text-red-500" : "text-emerald-600"}`}>
                              {pct.toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })
                    )}

                    {/* Totals row */}
                    {subjectSummary.length > 0 && (
                      <tr className="border-t-2 border-gray-200 bg-gray-100">
                        <td className="px-5 py-2.5 text-right text-xs font-bold text-gray-600">
                          Total
                        </td>
                        <td className="px-4 py-2.5 text-center text-xs font-bold text-gray-800">
                          {totalSessions}
                        </td>
                        <td className="px-4 py-2.5 text-center text-xs font-bold text-gray-800">
                          {totalPresent}
                        </td>
                        <td className={`px-4 py-2.5 text-center text-xs font-black ${isAtRisk ? "text-red-500" : "text-emerald-600"}`}>
                          {overallPct}%
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── DAY-WISE SLOT GRID ──────────────────────────────────────────── */}
        {/*
          FIX: replaced the single <button> wrapper (which contained a child <button>
          for the CSV export — invalid HTML) with a <div> row containing two
          separate sibling <button> elements: one for the label/toggle area and
          one for CSV export. No nesting.
        */}
        <div className="flex items-center justify-between px-5 py-3 bg-gray-50 border-t border-gray-100">
          {/* Left side — label acts as toggle */}
          <button
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-800 transition-colors"
            onClick={() => setSlotOpen((v) => !v)}
          >
            <Calendar size={12} /> Day-wise Slot Attendance
          </button>

          {/* Right side — CSV button + chevron, both independent */}
          <div className="flex items-center gap-2">
            <button
              onClick={onExportCSV}
              className="flex items-center gap-1 text-[10px] font-semibold text-gray-400 hover:text-teal-700 border border-gray-200 hover:border-teal-300 px-2 py-1 rounded-lg transition-all"
            >
              <Download size={10} /> CSV
            </button>
            <button
              onClick={() => setSlotOpen((v) => !v)}
              className="text-gray-400 hover:text-gray-600 transition-colors p-0.5"
              aria-label="Toggle day-wise attendance"
            >
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${slotOpen ? "" : "-rotate-90"}`}
              />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {slotOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 px-5 py-2.5 border-t border-gray-100 bg-white text-[10px] text-gray-500">
                {[
                  { v: "P",  label: "Present",       bg: "bg-emerald-50",  text: "text-emerald-600", border: "border-emerald-200" },
                  { v: "A",  label: "Absent",         bg: "bg-red-50",      text: "text-red-500",     border: "border-red-200"     },
                  { v: "NA", label: "No Attendance",  bg: "bg-blue-50",     text: "text-blue-500",    border: "border-blue-200"    },
                  { v: "–",  label: "No Lecture/Lab", bg: "bg-white",       text: "text-gray-300",    border: "border-gray-200"    },
                ].map(({ v, label, bg, text, border }) => (
                  <span key={v} className="flex items-center gap-1.5">
                    <span className={`inline-flex w-5 h-5 rounded-full border ${bg} ${text} ${border} items-center justify-center text-[9px] font-bold`}>
                      {v}
                    </span>
                    <span className="text-gray-500">{v} = {label}</span>
                  </span>
                ))}
              </div>

              {slotRows.length === 0 ? (
                <div className="text-center py-10 text-gray-300 text-sm border-t border-gray-100">
                  No attendance records yet
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[480px] border-t border-gray-100">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200">
                        <th className="text-left px-5 py-2.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-28">
                          Date
                        </th>
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <th
                            key={n}
                            className="text-center px-3 py-2.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider"
                          >
                            Slot {n}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {slotRows.map((row, i) => {
                        const rowBg = row.allPresent
                          ? "bg-emerald-50/40"
                          : row.anyPresent
                            ? ""
                            : "bg-red-50/20";

                        return (
                          <motion.tr
                            key={row.rawDate}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.02 }}
                            className={`border-b border-gray-100 ${rowBg} ${i % 2 === 0 ? "" : "bg-gray-50/30"}`}
                          >
                            <td className="px-5 py-2.5">
                              <div className="text-xs font-semibold text-gray-700">{row.fmtDate}</div>
                              <div className="text-[10px] text-gray-400">{row.day}</div>
                            </td>
                            {row.slots.map((s, j) => (
                              <SlotCell key={j} v={s} />
                            ))}
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}