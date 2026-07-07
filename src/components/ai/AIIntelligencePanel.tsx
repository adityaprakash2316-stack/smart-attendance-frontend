// src/components/ai/AIIntelligencePanel.tsx
//
// Master container for all 3 AI features:
//   Tab 1 — Predictive Risk Scoring       (PredictiveRiskPanel)
//   Tab 2 — Anomaly Detection             (AnomalyDetectionPanel)
//   Tab 3 — AI Attendance Insights        (AttendanceInsightsAI)
//
// Usage in TeacherDashboard:
//   import AIIntelligencePanel from "@/components/ai/AIIntelligencePanel";
//   // inside JSX, in the analytics tab or a new "AI" tab:
//   <AIIntelligencePanel records={allAttendance} />
//
// Props:
//   records — pass the `allAttendance` state from TeacherDashboard.
//             The panel will also fetch internally if records is empty.

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, ShieldAlert, Sparkles, Activity } from "lucide-react";
import PredictiveRiskPanel    from "./PredictiveRiskPanel";
import AnomalyDetectionPanel  from "./AnomalyDetectionPanel";
import AttendanceInsightsAI   from "./AttendanceInsightsAI";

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

interface Props {
  records: RawRecord[];
}

type AITab = "risk" | "anomaly" | "insights";

const AI_TABS: { v: AITab; label: string; icon: React.ReactNode; color: string; desc: string }[] = [
  {
    v:     "risk",
    label: "Risk Scoring",
    icon:  <Brain size={14} />,
    color: "#a855f7",
    desc:  "Predict which students will skip or attempt proxy",
  },
  {
    v:     "anomaly",
    label: "Anomaly Detection",
    icon:  <ShieldAlert size={14} />,
    color: "#ef4444",
    desc:  "Statistical outliers and suspicious check-in patterns",
  },
  {
    v:     "insights",
    label: "AI Insights",
    icon:  <Sparkles size={14} />,
    color: "#3b82f6",
    desc:  "Natural language analysis and recommendations",
  },
];

// ── Decorative header background ─────────────────────────────────────────────

function GridBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden rounded-t-2xl pointer-events-none">
      <div className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: "linear-gradient(rgba(0,229,255,1) 1px,transparent 1px),linear-gradient(90deg,rgba(0,229,255,1) 1px,transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
      <div className="absolute top-0 left-1/4 w-64 h-64 rounded-full bg-purple-500/10 blur-3xl -translate-y-1/2" />
      <div className="absolute top-0 right-1/4 w-48 h-48 rounded-full bg-blue-500/10 blur-3xl -translate-y-1/2" />
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────

export default function AIIntelligencePanel({ records }: Props) {
  const [activeTab, setActiveTab] = useState<AITab>("risk");

  // Summary counts for header badges
  const summary = useMemo(() => {
    const isPresent = (r: RawRecord) =>
      ["PRESENT", "TEMP_PRESENT", "FINAL_PRESENT"].includes(r.finalStatus);

    const byStudent: Record<number, { p: number; t: number }> = {};
    records.forEach(r => {
      if (!byStudent[r.studentId]) byStudent[r.studentId] = { p: 0, t: 0 };
      byStudent[r.studentId].t++;
      if (isPresent(r)) byStudent[r.studentId].p++;
    });

    const atRisk = Object.values(byStudent).filter(s => s.t >= 3 && (s.p / s.t) < 0.75).length;
    const flagged = records.filter(r => r.finalStatus === "FLAGGED").length;

    return { total: records.length, atRisk, flagged };
  }, [records]);

  return (
    <div
      className="rounded-2xl overflow-hidden shadow-2xl"
      style={{
        background:  "linear-gradient(180deg, #0a0a1a 0%, #050510 100%)",
        border:      "1px solid rgba(0,229,255,0.15)",
        boxShadow:   "0 0 40px rgba(0,100,255,0.05), inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      {/* ── Panel header ── */}
      <div className="relative px-6 pt-6 pb-5">
        <GridBackground />

        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          {/* Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: "rgba(0,229,255,0.1)", border: "1px solid rgba(0,229,255,0.2)" }}>
              <Activity size={20} style={{ color: "#00e5ff" }} />
            </div>
            <div>
              <h2 className="text-base font-black text-white tracking-tight">
                AI Intelligence Centre
              </h2>
              <p className="text-[11px]" style={{ color: "rgba(0,229,255,0.5)" }}>
                Predictive · Anomaly · Insights
              </p>
            </div>
          </div>

          {/* Summary pills */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold"
              style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.25)", color: "#fca5a5" }}>
              <ShieldAlert size={11} />
              {summary.atRisk} at risk
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold"
              style={{ background: "rgba(245,158,11,0.15)", border: "1px solid rgba(245,158,11,0.25)", color: "#fcd34d" }}>
              {summary.flagged} flagged
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold"
              style={{ background: "rgba(0,229,255,0.08)", border: "1px solid rgba(0,229,255,0.15)", color: "#67e8f9" }}>
              {summary.total} records
            </div>
          </div>
        </div>

        {/* Tab nav */}
        <div className="relative mt-5 flex gap-1 bg-white/5 border border-white/10 rounded-xl p-1">
          {AI_TABS.map(tab => (
            <button
              key={tab.v}
              onClick={() => setActiveTab(tab.v)}
              className="relative flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all"
              style={{
                color:      activeTab === tab.v ? "#fff" : "rgba(255,255,255,0.35)",
                background: activeTab === tab.v ? `${tab.color}22` : "transparent",
                border:     activeTab === tab.v ? `1px solid ${tab.color}44` : "1px solid transparent",
              }}
            >
              <span style={{ color: activeTab === tab.v ? tab.color : "inherit" }}>{tab.icon}</span>
              <span className="hidden sm:inline">{tab.label}</span>

              {/* Active indicator dot */}
              {activeTab === tab.v && (
                <motion.span
                  layoutId="aiTabDot"
                  className="absolute -bottom-px left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full"
                  style={{ background: tab.color }}
                />
              )}
            </button>
          ))}
        </div>

        {/* Tab description */}
        <p className="relative mt-2 text-[11px] text-center"
          style={{ color: "rgba(255,255,255,0.2)" }}>
          {AI_TABS.find(t => t.v === activeTab)?.desc}
        </p>
      </div>

      {/* ── Tab content ── */}
      <div className="px-6 pb-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === "risk" && (
              <PredictiveRiskPanel
                records={records}
                autoFetch={records.length === 0}
              />
            )}
            {activeTab === "anomaly" && (
              <AnomalyDetectionPanel
                records={records}
                autoFetch={records.length === 0}
              />
            )}
            {activeTab === "insights" && (
              <AttendanceInsightsAI records={records} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}