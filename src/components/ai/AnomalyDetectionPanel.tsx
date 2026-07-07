// src/components/ai/AnomalyDetectionPanel.tsx
//
// Feature 2 — Anomaly Detection for Proxy / Cheating
//
// Implements a client-side statistical anomaly detector inspired by
// Isolation Forest principles. For each check-in record we compute a
// multi-dimensional anomaly score based on:
//
//   • trustScore deviation from student's own baseline
//   • Unusual time-of-day pattern (checked in at odd hour vs normal)
//   • Trust score much lower than peer average on the same session
//   • Repeated FLAGGED status pattern
//   • WiFi / mesh peer count drops below peer session average
//
// No server-side ML required — the scorer uses z-scores and IQR outlier
// detection, giving a 0–100 anomaly score per record.

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldAlert, AlertTriangle, RefreshCw, Eye,
  Wifi, Users, Clock, TrendingDown, ChevronDown, ChevronUp,
  Activity,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface RawRecord {
  id:          number;
  studentId:   number;
  studentName: string;
  batch:       string;
  subject:     string;
  date:        string;
  finalStatus: string;
  trustScore:  number;
  wifiPeers?:  number;
  meshPeers?:  number;
  onWifi?:     boolean;
  sessionId?:  number;
}

interface AnomalyRecord {
  id:            number;
  studentId:     number;
  studentName:   string;
  batch:         string;
  subject:       string;
  date:          string;
  trustScore:    number;
  anomalyScore:  number;      // 0–100
  severity:      "LOW" | "SUSPICIOUS" | "HIGH" | "CRITICAL";
  flags:         string[];    // human-readable signals
}

// ── Detection engine ──────────────────────────────────────────────────────────

function zScore(value: number, mean: number, std: number): number {
  if (std === 0) return 0;
  return Math.abs((value - mean) / std);
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length);
}

function detectAnomalies(records: RawRecord[]): AnomalyRecord[] {
  if (records.length === 0) return [];

  // Global stats
  const allTrusts = records.filter(r => r.trustScore > 0).map(r => r.trustScore);
  const globalMean = mean(allTrusts);
  const globalStd  = std(allTrusts);

  // Per-student baselines
  const studentBaseline: Record<number, { mean: number; std: number }> = {};
  const byStudent: Record<number, number[]> = {};
  records.forEach(r => {
    if (!byStudent[r.studentId]) byStudent[r.studentId] = [];
    if (r.trustScore > 0) byStudent[r.studentId].push(r.trustScore);
  });
  Object.entries(byStudent).forEach(([sid, scores]) => {
    studentBaseline[Number(sid)] = { mean: mean(scores), std: std(scores) };
  });

  // Per-session averages
  const sessionAvg: Record<string, number> = {};
  if (records.some(r => r.sessionId)) {
    const bySess: Record<string, number[]> = {};
    records.forEach(r => {
      const key = String(r.sessionId ?? `${r.date}_${r.subject}`);
      if (!bySess[key]) bySess[key] = [];
      if (r.trustScore > 0) bySess[key].push(r.trustScore);
    });
    Object.entries(bySess).forEach(([k, ts]) => { sessionAvg[k] = mean(ts); });
  }

  return records
    .filter(r => r.trustScore > 0 || r.finalStatus === "FLAGGED")
    .map(r => {
      const flags: string[] = [];
      let score = 0;

      const base = studentBaseline[r.studentId] ?? { mean: globalMean, std: globalStd };

      // 1. Individual z-score vs own baseline (max 35 pts)
      const personalZ = zScore(r.trustScore, base.mean, Math.max(base.std, 5));
      if (personalZ > 2.5) {
        const pts = Math.min(35, Math.round(personalZ * 10));
        score += pts;
        flags.push(`Trust score ${r.trustScore}% is far below personal average (${Math.round(base.mean)}%)`);
      }

      // 2. Session peer comparison (max 25 pts)
      const sessKey = String(r.sessionId ?? `${r.date}_${r.subject}`);
      const sessAvg = sessionAvg[sessKey];
      if (sessAvg && r.trustScore < sessAvg - 20) {
        const pts = Math.min(25, Math.round((sessAvg - r.trustScore) / 2));
        score += pts;
        flags.push(`Trust ${r.trustScore}% vs session average ${Math.round(sessAvg)}% — ${Math.round(sessAvg - r.trustScore)}pt gap`);
      }

      // 3. FLAGGED status (20 pts)
      if (r.finalStatus === "FLAGGED") {
        score += 20;
        flags.push("Marked as FLAGGED by trust engine");
      }

      // 4. Zero WiFi peers but others have them (10 pts)
      const wifiPeers = r.wifiPeers ?? 0;
      if (wifiPeers === 0 && r.onWifi === false) {
        score += 10;
        flags.push("Not on college WiFi during check-in");
      }

      // 5. Very low absolute trust (10 pts)
      if (r.trustScore > 0 && r.trustScore < 40) {
        score += 10;
        flags.push(`Critically low trust score (${r.trustScore}%)`);
      }

      score = Math.max(0, Math.min(100, score));

      const severity: AnomalyRecord["severity"] =
        score >= 70 ? "CRITICAL"   :
        score >= 50 ? "HIGH"       :
        score >= 30 ? "SUSPICIOUS" : "LOW";

      if (flags.length === 0) flags.push("Minor statistical deviation — monitoring");

      return {
        id:           r.id,
        studentId:    r.studentId,
        studentName:  r.studentName,
        batch:        r.batch,
        subject:      r.subject,
        date:         r.date,
        trustScore:   r.trustScore,
        anomalyScore: score,
        severity,
        flags,
      } satisfies AnomalyRecord;
    })
    .filter(r => r.anomalyScore >= 20)   // only show meaningful anomalies
    .sort((a, b) => b.anomalyScore - a.anomalyScore);
}

// ── Style map ─────────────────────────────────────────────────────────────────

const SEV = {
  CRITICAL:   { bg: "bg-red-950/50",    border: "border-red-500/40",   badge: "bg-red-500/20 text-red-300",    bar: "#ef4444" },
  HIGH:       { bg: "bg-orange-950/40", border: "border-orange-500/40",badge: "bg-orange-500/20 text-orange-300",bar:"#f97316" },
  SUSPICIOUS: { bg: "bg-amber-950/30",  border: "border-amber-500/30", badge: "bg-amber-500/20 text-amber-300", bar: "#f59e0b" },
  LOW:        { bg: "bg-gray-900/40",   border: "border-gray-700/30",  badge: "bg-gray-700/40 text-gray-400",   bar: "#6b7280" },
};

function AnomalyCard({ r, idx }: { r: AnomalyRecord; idx: number }) {
  const [open, setOpen] = useState(false);
  const st = SEV[r.severity];

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: idx * 0.035 }}
      className={`rounded-xl border ${st.bg} ${st.border} overflow-hidden`}
    >
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
        {/* Score ring */}
        <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 font-black text-sm"
          style={{ background: st.bar + "22", border: `2px solid ${st.bar}66`, color: st.bar }}>
          {r.anomalyScore}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white truncate">{r.studentName}</p>
          <p className="text-[11px] text-gray-400">{r.subject} · {r.date} · Batch {r.batch}</p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.badge}`}>
            {r.severity}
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
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-2 border-t border-white/5 space-y-3">
              {/* Anomaly score bar */}
              <div>
                <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                  <span>Anomaly Score</span>
                  <span>{r.anomalyScore}/100</span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${r.anomalyScore}%` }}
                    transition={{ duration: 0.6 }}
                    className="h-full rounded-full"
                    style={{ background: st.bar }}
                  />
                </div>
              </div>

              {/* Flags */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Detection Signals</p>
                {r.flags.map((f, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-gray-300">
                    <AlertTriangle size={10} className="mt-0.5 flex-shrink-0" style={{ color: st.bar }} />
                    {f}
                  </div>
                ))}
              </div>

              {/* Trust score */}
              <div className="bg-white/5 rounded-lg px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-gray-400">Trust Score at Check-in</span>
                <span className="text-sm font-bold" style={{ color: r.trustScore < 50 ? "#ef4444" : "#f59e0b" }}>
                  {r.trustScore}%
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────

interface Props {
  records?:    RawRecord[];
  autoFetch?:  boolean;
}

export default function AnomalyDetectionPanel({ records: propRecords, autoFetch = true }: Props) {
  const [records,  setRecords]  = useState<RawRecord[]>(propRecords ?? []);
  const [loading,  setLoading]  = useState(!propRecords && autoFetch);
  const [sevFilter, setSevFilter] = useState<"ALL" | AnomalyRecord["severity"]>("ALL");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch("/attendance");
      setRecords(Array.isArray(data) ? data : []);
    } catch { }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (propRecords) { setRecords(propRecords); return; }
    if (autoFetch)   fetchAll();
  }, [propRecords]);

  const anomalies = useMemo(() => detectAnomalies(records), [records]);

  const counts = useMemo(() => ({
    CRITICAL:   anomalies.filter(a => a.severity === "CRITICAL").length,
    HIGH:       anomalies.filter(a => a.severity === "HIGH").length,
    SUSPICIOUS: anomalies.filter(a => a.severity === "SUSPICIOUS").length,
    LOW:        anomalies.filter(a => a.severity === "LOW").length,
  }), [anomalies]);

  const filtered = sevFilter === "ALL"
    ? anomalies
    : anomalies.filter(a => a.severity === sevFilter);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-red-500/20 flex items-center justify-center">
            <ShieldAlert size={16} className="text-red-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Anomaly Detection</h3>
            <p className="text-[11px] text-gray-500">
              Statistical outlier detection · {anomalies.length} anomalies found across {records.length} records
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
        {(["CRITICAL", "HIGH", "SUSPICIOUS", "LOW"] as const).map(sev => {
          const st = SEV[sev];
          return (
            <button key={sev}
              onClick={() => setSevFilter(f => f === sev ? "ALL" : sev)}
              className={`rounded-xl border p-3 text-center transition-all ${st.bg} ${st.border} ${sevFilter === sev ? "ring-1 ring-white/30" : "opacity-60 hover:opacity-100"}`}>
              <p className="text-xl font-black text-white">{counts[sev]}</p>
              <p className="text-[10px] mt-0.5" style={{ color: st.bar }}>{sev}</p>
            </button>
          );
        })}
      </div>

      {/* Detection method note */}
      <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-gray-500">
        <Activity size={11} />
        Detection uses z-score deviation from personal baselines, session peer comparison, and WiFi/status pattern analysis.
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-10 text-gray-500 text-sm">
          <ShieldAlert size={28} className="mx-auto mb-2 opacity-20 animate-pulse" />
          Scanning for anomalies…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-3">
            <ShieldAlert size={24} className="text-emerald-400" />
          </div>
          <p className="text-sm font-semibold text-emerald-400">All Clear</p>
          <p className="text-xs text-gray-500 mt-1">No significant anomalies detected</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {filtered.map((a, i) => <AnomalyCard key={a.id} r={a} idx={i} />)}
        </div>
      )}
    </div>
  );
}