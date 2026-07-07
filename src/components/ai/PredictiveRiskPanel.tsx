// src/components/ai/PredictiveRiskPanel.tsx
//
// Feature 1 — Predictive Attendance & Risk Scoring
//
// Uses real attendance data from GET /attendance and GET /attendance/student/:id
// to compute per-student risk scores client-side using a weighted linear model:
//
//   riskScore = f(
//     30-day attendance rate,      weight 0.40
//     trust score trend,           weight 0.25
//     day-of-week skip pattern,    weight 0.15
//     consecutive absences streak, weight 0.20
//   )
//
// No external ML service needed — runs fully in the browser.
// Swap computeRisk() for a real model endpoint later without changing the UI.

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, TrendingUp, TrendingDown, Minus,
  AlertTriangle, ChevronDown, ChevronUp,
  RefreshCw, Zap, ShieldAlert, Users, Target,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface RawRecord {
  id: number;
  studentId: number;
  studentName: string;
  batch: string;
  subject: string;
  date: string;          // "YYYY-MM-DD"
  finalStatus: string;   // PRESENT | ABSENT | FLAGGED | TEMP_PRESENT
  trustScore: number;
}

interface StudentRisk {
  studentId:      number;
  studentName:    string;
  batch:          string;
  riskScore:      number;   // 0–100 (higher = more likely to skip/proxy)
  riskLevel:      "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  attendancePct:  number;
  avgTrust:       number;
  trend:          "IMPROVING" | "STABLE" | "DECLINING";
  streak:         number;   // consecutive absences
  topSubject:     string;   // subject with worst attendance
  signals:        string[]; // human-readable reasons
}

// ── Risk computation (client-side model) ──────────────────────────────────────

function computeRisk(records: RawRecord[]): StudentRisk[] {
  // Group by student
  const byStudent: Record<number, RawRecord[]> = {};
  records.forEach(r => {
    if (!byStudent[r.studentId]) byStudent[r.studentId] = [];
    byStudent[r.studentId].push(r);
  });

  const now = new Date();
  const cutoff30 = new Date(now);
  cutoff30.setDate(cutoff30.getDate() - 30);

  return Object.entries(byStudent).map(([sid, recs]) => {
    const studentId = Number(sid);
    const { studentName, batch } = recs[0];

    // Sort chronologically
    const sorted = [...recs].sort((a, b) => a.date.localeCompare(b.date));

    const isPresent = (r: RawRecord) =>
      ["PRESENT", "TEMP_PRESENT", "FINAL_PRESENT"].includes(r.finalStatus);

    // 1. 30-day attendance rate
    const recent = sorted.filter(r => new Date(r.date) >= cutoff30);
    const rate30 = recent.length > 0
      ? recent.filter(isPresent).length / recent.length
      : (sorted.filter(isPresent).length / Math.max(sorted.length, 1));

    // 2. Trust score avg
    const withTrust = recs.filter(r => r.trustScore > 0);
    const avgTrust  = withTrust.length > 0
      ? withTrust.reduce((s, r) => s + r.trustScore, 0) / withTrust.length
      : 50;

    // 3. Trust trend (last 5 vs previous 5)
    const trustArr = sorted.filter(r => r.trustScore > 0).map(r => r.trustScore);
    const half = Math.floor(trustArr.length / 2);
    const recentTrust = trustArr.slice(-5).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(5, trustArr.slice(-5).length));
    const olderTrust  = trustArr.slice(0, 5).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(5, trustArr.slice(0, 5).length));
    const trustDelta  = recentTrust - olderTrust;

    // 4. Consecutive absence streak at end
    let streak = 0;
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (!isPresent(sorted[i])) streak++;
      else break;
    }

    // 5. Day-of-week skip pattern (Mon/Fri = higher risk)
    const skipDays = sorted.filter(r => !isPresent(r)).map(r => new Date(r.date).getDay());
    const monFriSkips = skipDays.filter(d => d === 1 || d === 5).length;
    const dayRiskFactor = skipDays.length > 0 ? monFriSkips / skipDays.length : 0;

    // 6. Worst subject
    const bySubject: Record<string, { p: number; t: number }> = {};
    recs.forEach(r => {
      if (!bySubject[r.subject]) bySubject[r.subject] = { p: 0, t: 0 };
      bySubject[r.subject].t++;
      if (isPresent(r)) bySubject[r.subject].p++;
    });
    const subjectRates = Object.entries(bySubject).map(([sub, { p, t }]) => ({ sub, rate: p / t }));
    subjectRates.sort((a, b) => a.rate - b.rate);
    const topSubject = subjectRates[0]?.sub ?? "—";

    // ── Weighted risk score ────────────────────────────────────────────────
    const absenceRisk   = (1 - rate30) * 40;          // 0–40
    const trustRisk     = ((100 - avgTrust) / 100) * 25; // 0–25
    const streakRisk    = Math.min(streak * 4, 20);   // 0–20
    const dayRisk       = dayRiskFactor * 15;          // 0–15

    let riskScore = Math.round(absenceRisk + trustRisk + streakRisk + dayRisk);
    riskScore = Math.max(0, Math.min(100, riskScore));

    const riskLevel: StudentRisk["riskLevel"] =
      riskScore >= 70 ? "CRITICAL" :
      riskScore >= 50 ? "HIGH"     :
      riskScore >= 30 ? "MEDIUM"   : "LOW";

    const trend: StudentRisk["trend"] =
      trustDelta >  5 ? "IMPROVING" :
      trustDelta < -5 ? "DECLINING" : "STABLE";

    // ── Signal explanations ────────────────────────────────────────────────
    const signals: string[] = [];
    if (rate30 < 0.75) signals.push(`Attendance ${Math.round(rate30 * 100)}% — below 75% threshold`);
    if (avgTrust < 60) signals.push(`Low avg trust score (${Math.round(avgTrust)})`);
    if (streak >= 3)   signals.push(`${streak} consecutive absences`);
    if (dayRiskFactor > 0.5) signals.push("Skips mostly on Mon/Fri (pattern detected)");
    if (subjectRates[0]?.rate < 0.6) signals.push(`Lowest attendance in ${topSubject}`);
    if (signals.length === 0) signals.push("No significant risk signals detected");

    return {
      studentId,
      studentName,
      batch,
      riskScore,
      riskLevel,
      attendancePct: Math.round(rate30 * 100),
      avgTrust:      Math.round(avgTrust),
      trend,
      streak,
      topSubject,
      signals,
    };
  }).sort((a, b) => b.riskScore - a.riskScore);
}

// ── Sub-components ────────────────────────────────────────────────────────────

const LEVEL_STYLE = {
  CRITICAL: { bg: "bg-red-950/40",    border: "border-red-500/30",   badge: "bg-red-500/20 text-red-300",    bar: "#ef4444", label: "CRITICAL" },
  HIGH:     { bg: "bg-orange-950/30", border: "border-orange-500/30",badge: "bg-orange-500/20 text-orange-300",bar: "#f97316",label: "HIGH RISK"},
  MEDIUM:   { bg: "bg-amber-950/20",  border: "border-amber-500/30", badge: "bg-amber-500/20 text-amber-300", bar: "#f59e0b", label: "MEDIUM"  },
  LOW:      { bg: "bg-emerald-950/20",border: "border-emerald-500/20",badge:"bg-emerald-500/20 text-emerald-300",bar:"#10b981",label:"LOW RISK"},
};

function TrendIcon({ trend }: { trend: StudentRisk["trend"] }) {
  if (trend === "IMPROVING") return <TrendingUp  size={13} className="text-emerald-400" />;
  if (trend === "DECLINING") return <TrendingDown size={13} className="text-red-400"    />;
  return <Minus size={13} className="text-gray-400" />;
}

function RiskCard({ s, idx }: { s: StudentRisk; idx: number }) {
  const [open, setOpen] = useState(false);
  const st = LEVEL_STYLE[s.riskLevel];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.04 }}
      className={`rounded-xl border ${st.bg} ${st.border} overflow-hidden`}
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-4 px-4 py-3 text-left"
      >
        {/* Avatar */}
        <div className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm text-white flex-shrink-0"
          style={{ background: st.bar + "33", border: `1px solid ${st.bar}55` }}>
          {s.studentName[0]}
        </div>

        {/* Name + batch */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white truncate">{s.studentName}</p>
          <p className="text-[11px] text-gray-400">Batch {s.batch}</p>
        </div>

        {/* Risk score bar */}
        <div className="hidden sm:flex flex-col items-end gap-1 w-28">
          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${s.riskScore}%`, background: st.bar }} />
          </div>
          <span className="text-[10px] text-gray-400">{s.attendancePct}% attendance</span>
        </div>

        {/* Badge + trend + chevron */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <TrendIcon trend={s.trend} />
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.badge}`}>
            {s.riskScore}
          </span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.badge}`}>
            {st.label}
          </span>
          {open ? <ChevronUp size={14} className="text-gray-500" /> : <ChevronDown size={14} className="text-gray-500" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-3">
              {/* Stats row */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Attendance", value: `${s.attendancePct}%`, color: s.attendancePct < 75 ? "#ef4444" : "#10b981" },
                  { label: "Avg Trust",  value: `${s.avgTrust}%`,      color: s.avgTrust < 60 ? "#f97316" : "#3b82f6"     },
                  { label: "Abs Streak", value: `${s.streak}d`,        color: s.streak >= 3 ? "#ef4444" : "#9ca3af"       },
                ].map(m => (
                  <div key={m.label} className="bg-white/5 rounded-lg p-2.5 text-center">
                    <p className="text-base font-black" style={{ color: m.color }}>{m.value}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">{m.label}</p>
                  </div>
                ))}
              </div>

              {/* Signals */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Risk Signals</p>
                {s.signals.map((sig, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-gray-300">
                    <AlertTriangle size={11} className="mt-0.5 flex-shrink-0" style={{ color: st.bar }} />
                    {sig}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  /** Pass pre-fetched allAttendance from TeacherDashboard to avoid double-fetch */
  records?: RawRecord[];
  /** If not passed, component fetches from GET /attendance itself */
  autoFetch?: boolean;
}

export default function PredictiveRiskPanel({ records: propRecords, autoFetch = true }: Props) {
  const [records,  setRecords]  = useState<RawRecord[]>(propRecords ?? []);
  const [loading,  setLoading]  = useState(!propRecords && autoFetch);
  const [filter,   setFilter]   = useState<"ALL" | "CRITICAL" | "HIGH" | "MEDIUM" | "LOW">("ALL");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch("/attendance");
      setRecords(Array.isArray(data) ? data : []);
    } catch { /* non-critical */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (propRecords) { setRecords(propRecords); return; }
    if (autoFetch)   fetchAll();
  }, [propRecords]);

  const risks = useMemo(() => computeRisk(records), [records]);

  const counts = useMemo(() => ({
    CRITICAL: risks.filter(r => r.riskLevel === "CRITICAL").length,
    HIGH:     risks.filter(r => r.riskLevel === "HIGH").length,
    MEDIUM:   risks.filter(r => r.riskLevel === "MEDIUM").length,
    LOW:      risks.filter(r => r.riskLevel === "LOW").length,
  }), [risks]);

  const filtered = filter === "ALL" ? risks : risks.filter(r => r.riskLevel === filter);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
            <Brain size={16} className="text-purple-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Predictive Risk Scoring</h3>
            <p className="text-[11px] text-gray-500">
              {risks.length} students · weighted model (30d attendance, trust, streaks, patterns)
            </p>
          </div>
        </div>
        <button onClick={fetchAll}
          className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 transition-all">
          <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* Summary pills */}
      <div className="grid grid-cols-4 gap-2">
        {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map(level => {
          const st = LEVEL_STYLE[level];
          return (
            <button key={level}
              onClick={() => setFilter(f => f === level ? "ALL" : level)}
              className={`rounded-xl border p-3 text-center transition-all ${st.bg} ${st.border} ${filter === level ? "ring-1 ring-white/30" : "opacity-70 hover:opacity-100"}`}>
              <p className="text-xl font-black text-white">{counts[level]}</p>
              <p className="text-[10px] mt-0.5" style={{ color: st.bar }}>{level}</p>
            </button>
          );
        })}
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-10 text-gray-500 text-sm">
          <Brain size={28} className="mx-auto mb-2 opacity-20 animate-pulse" />
          Computing risk scores…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 text-gray-500 text-sm">
          No students match this filter.
        </div>
      ) : (
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {filtered.map((s, i) => <RiskCard key={s.studentId} s={s} idx={i} />)}
        </div>
      )}
    </div>
  );
}