import { useState, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles, ChevronDown, ChevronUp,
  AlertTriangle, Lightbulb, BarChart3, Loader2,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

const AI_PROXY_PATH = "/api/ai/insights";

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
}

interface InsightSection {
  title:   string;
  icon:    React.ReactNode;
  content: string[];
  color:   string;
}

interface AIReport {
  summary:         string;
  findings:        string[];
  recommendations: string[];
  batchRisks:      { batch: string; pct: number; risk: string }[];
  generatedAt:     string;
}

// ── Analytics builder ─────────────────────────────────────────────────────────

function buildAnalytics(records: RawRecord[]) {
  const isPresent = (r: RawRecord) =>
    ["PRESENT", "TEMP_PRESENT", "FINAL_PRESENT"].includes(r.finalStatus);

  const total      = records.length;
  const present    = records.filter(isPresent).length;
  const flagged    = records.filter(r => r.finalStatus === "FLAGGED").length;
  const absent     = records.filter(r => r.finalStatus === "ABSENT").length;
  const overallPct = total > 0 ? Math.round((present / total) * 100) : 0;

  const withTrust = records.filter(r => r.trustScore > 0);
  const avgTrust  = withTrust.length > 0
    ? Math.round(withTrust.reduce((s, r) => s + r.trustScore, 0) / withTrust.length)
    : 0;

  // By batch
  const byBatch: Record<string, { p: number; t: number }> = {};
  records.forEach(r => {
    if (!byBatch[r.batch]) byBatch[r.batch] = { p: 0, t: 0 };
    byBatch[r.batch].t++;
    if (isPresent(r)) byBatch[r.batch].p++;
  });
  const batchStats = Object.entries(byBatch)
    .map(([batch, { p, t }]) => ({ batch, total: t, present: p, pct: Math.round((p / t) * 100) }))
    .sort((a, b) => a.pct - b.pct);

  // By subject
  const bySubject: Record<string, { p: number; t: number }> = {};
  records.forEach(r => {
    if (!bySubject[r.subject]) bySubject[r.subject] = { p: 0, t: 0 };
    bySubject[r.subject].t++;
    if (isPresent(r)) bySubject[r.subject].p++;
  });
  const subjectStats = Object.entries(bySubject)
    .map(([sub, { p, t }]) => ({ subject: sub, pct: Math.round((p / t) * 100), total: t }))
    .sort((a, b) => a.pct - b.pct);

  // At-risk students (< 75%, min 3 sessions)
  const byStudent: Record<number, { name: string; p: number; t: number }> = {};
  records.forEach(r => {
    if (!byStudent[r.studentId]) byStudent[r.studentId] = { name: r.studentName, p: 0, t: 0 };
    byStudent[r.studentId].t++;
    if (isPresent(r)) byStudent[r.studentId].p++;
  });
  const atRisk = Object.entries(byStudent)
    .map(([, { name, p, t }]) => ({ name, pct: Math.round((p / t) * 100), total: t }))
    .filter(s => s.pct < 75 && s.total >= 3)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 8);

  // Day-of-week pattern
  const byDay: Record<number, { p: number; t: number }> = {};
  records.forEach(r => {
    const day = new Date(r.date).getDay();
    if (!byDay[day]) byDay[day] = { p: 0, t: 0 };
    byDay[day].t++;
    if (isPresent(r)) byDay[day].p++;
  });
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayPattern = Object.entries(byDay)
    .map(([d, { p, t }]) => ({ day: DAYS[Number(d)], pct: Math.round((p / t) * 100), t }))
    .sort((a, b) => a.pct - b.pct);

  return {
    total, present, flagged, absent, overallPct, avgTrust,
    batchStats, subjectStats, atRisk, dayPattern,
    atRiskCount:  atRisk.length,
    worstBatch:   batchStats[0],
    bestBatch:    batchStats[batchStats.length - 1],
    worstSubject: subjectStats[0],
  };
}

// ── Prompt builder ────────────────────────────────────────────────────────────

function buildPrompt(analytics: ReturnType<typeof buildAnalytics>): string {
  return `You are an educational data analyst. Analyze this attendance data and provide actionable insights for a teacher.

DATA SUMMARY:
- Total records: ${analytics.total}
- Overall attendance: ${analytics.overallPct}% (${analytics.present} present, ${analytics.absent} absent, ${analytics.flagged} flagged)
- Average trust score: ${analytics.avgTrust}%
- At-risk students (below 75%): ${analytics.atRiskCount}

BATCH BREAKDOWN (sorted worst to best):
${analytics.batchStats.slice(0, 6).map(b => `  ${b.batch}: ${b.pct}% (${b.total} records)`).join("\n")}

SUBJECT BREAKDOWN (worst first):
${analytics.subjectStats.slice(0, 5).map(s => `  ${s.subject}: ${s.pct}% (${s.total} sessions)`).join("\n")}

AT-RISK STUDENTS:
${analytics.atRisk.slice(0, 5).map(s => `  ${s.name}: ${s.pct}% (${s.total} sessions)`).join("\n")}

DAY-OF-WEEK PATTERN (worst first):
${analytics.dayPattern.slice(0, 4).map(d => `  ${d.day}: ${d.pct}%`).join("\n")}

Respond ONLY with a JSON object in this exact structure (no markdown, no preamble):
{
  "summary": "2-3 sentence executive summary of the overall attendance situation",
  "findings": [
    "Finding 1 — specific, data-backed observation",
    "Finding 2 — specific, data-backed observation",
    "Finding 3 — specific, data-backed observation",
    "Finding 4 — specific, data-backed observation",
    "Finding 5 — specific, data-backed observation"
  ],
  "recommendations": [
    "Actionable recommendation 1 for the teacher",
    "Actionable recommendation 2 for the teacher",
    "Actionable recommendation 3 for the teacher",
    "Actionable recommendation 4 for the teacher"
  ]
}`;
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  records: RawRecord[];
}

export default function AttendanceInsightsAI({ records }: Props) {
  const [report,   setReport]   = useState<AIReport | null>(null);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>("findings");

  const analytics = useMemo(() => buildAnalytics(records), [records]);

  const quickStats = [
    { label: "Overall",   value: `${analytics.overallPct}%`,   sub: "attendance rate",  color: analytics.overallPct >= 75 ? "#10b981" : "#ef4444" },
    { label: "Avg Trust", value: `${analytics.avgTrust}%`,      sub: "check-in score",   color: "#3b82f6" },
    { label: "At Risk",   value: String(analytics.atRiskCount), sub: "< 75% students",   color: analytics.atRiskCount > 0 ? "#f59e0b" : "#10b981" },
    { label: "Flagged",   value: String(analytics.flagged),     sub: "total records",    color: analytics.flagged > 0 ? "#ef4444" : "#10b981" },
  ];

  const generateInsights = useCallback(async () => {
    if (records.length === 0) {
      setError("No attendance records to analyse yet.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(`${getApiBase()}${AI_PROXY_PATH}`, {
        method: "POST",
        headers: {
          "Content-Type":               "application/json",
          "Authorization":              `Bearer ${token}`,
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({
          prompt: buildPrompt(analytics),
          meta: {
            totalRecords: analytics.total,
            overallPct:   analytics.overallPct,
            atRiskCount:  analytics.atRiskCount,
            flaggedCount: analytics.flagged,
          },
        }),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        throw new Error(
          response.status === 404
            ? `Backend route ${AI_PROXY_PATH} not found.`
            : response.status === 401
            ? "Unauthorized — check your auth token."
            : `Backend error ${response.status}: ${errText}`
        );
      }

      const data = await response.json();

      const rawText: string =
        data.text ?? data.content ?? data.response ?? JSON.stringify(data);

      const clean  = rawText.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(clean);

      setReport({
        summary:         parsed.summary         ?? "",
        findings:        Array.isArray(parsed.findings)        ? parsed.findings        : [],
        recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
        batchRisks: analytics.batchStats.slice(0, 5).map(b => ({
          batch: b.batch,
          pct:   b.pct,
          risk:  b.pct < 60 ? "CRITICAL" : b.pct < 75 ? "AT RISK" : "OK",
        })),
        generatedAt: new Date().toLocaleTimeString(),
      });

    } catch (err: any) {
      console.error("[AttendanceInsightsAI] error:", err);
      if (err.message?.includes("Failed to fetch") || err.message?.includes("CORS")) {
        setError("Cannot reach backend. Make sure your backend server is running.");
      } else if (err.message?.includes("JSON")) {
        setError("AI returned unexpected format — please try again.");
      } else {
        setError(err.message ?? "Failed to generate insights.");
      }
    } finally {
      setLoading(false);
    }
  }, [analytics, records.length]);

  const sections: InsightSection[] = report ? [
    {
      title:   "Key Findings",
      icon:    <BarChart3 size={14} />,
      content: report.findings,
      color:   "#3b82f6",
    },
    {
      title:   "Recommendations",
      icon:    <Lightbulb size={14} />,
      content: report.recommendations,
      color:   "#10b981",
    },
  ] : [];

  return (
    <div className="space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
            <Sparkles size={16} className="text-blue-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">AI Attendance Insights</h3>
            <p className="text-[11px] text-gray-500">
              Natural language analysis powered by Groq · {records.length} records
            </p>
          </div>
        </div>
        <button
          onClick={generateInsights}
          disabled={loading}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all disabled:opacity-50
            bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30"
        >
          {loading
            ? <><Loader2 size={11} className="animate-spin" /> Generating…</>
            : <><Sparkles size={11} /> {report ? "Regenerate" : "Generate Insights"}</>}
        </button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-4 gap-2">
        {quickStats.map(s => (
          <div key={s.label} className="rounded-xl bg-white/5 border border-white/10 p-3 text-center">
            <p className="text-xl font-black" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">{s.sub}</p>
            <p className="text-[10px] text-gray-600">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Batch overview bars */}
      {analytics.batchStats.length > 0 && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2">
          <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Batch Overview</p>
          {analytics.batchStats.slice(0, 5).map(b => (
            <div key={b.batch} className="flex items-center gap-3">
              <span className="text-xs text-gray-400 w-20 truncate">{b.batch}</span>
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{
                  width:      `${b.pct}%`,
                  background: b.pct < 60 ? "#ef4444" : b.pct < 75 ? "#f59e0b" : "#10b981",
                }} />
              </div>
              <span className="text-xs font-bold text-gray-300 w-8 text-right">{b.pct}%</span>
            </div>
          ))}
        </div>
      )}

      {/* Empty state — ready to generate, no warning box */}
      {!report && !loading && !error && (
        <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-6 text-center space-y-2">
          <Sparkles size={20} className="text-blue-400 mx-auto" />
          <p className="text-sm text-gray-400">Click <span className="text-blue-300 font-semibold">Generate Insights</span> to get AI analysis of your attendance data.</p>
        </div>
      )}

      {/* Error display */}
      {error && (
        <div className="flex flex-col gap-1 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={14} /> Error
          </div>
          <p className="text-xs text-red-400/80">{error}</p>
        </div>
      )}

      {/* Loading animation */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-10 gap-3">
          <div className="relative w-12 h-12">
            <div className="absolute inset-0 rounded-full border-2 border-blue-500/20 animate-ping" />
            <div className="absolute inset-0 rounded-full border-2 border-blue-500/40" />
            <div className="absolute inset-2 rounded-full bg-blue-500/20 flex items-center justify-center">
              <Sparkles size={14} className="text-blue-400 animate-pulse" />
            </div>
          </div>
          <p className="text-sm text-gray-400">Groq is analysing your attendance data…</p>
        </div>
      )}

      {/* AI Report */}
      <AnimatePresence>
        {report && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            {/* Summary card */}
            <div className="bg-blue-950/30 border border-blue-500/20 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles size={12} className="text-blue-400" />
                <span className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider">
                  AI Summary · Generated {report.generatedAt}
                </span>
              </div>
              <p className="text-sm text-gray-200 leading-relaxed">{report.summary}</p>
            </div>

            {/* Findings + Recommendations (collapsible) */}
            {sections.map(sec => (
              <div key={sec.title} className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                <button
                  onClick={() => setExpanded(e => e === sec.title ? null : sec.title)}
                  className="w-full flex items-center justify-between px-4 py-3"
                >
                  <div className="flex items-center gap-2">
                    <span style={{ color: sec.color }}>{sec.icon}</span>
                    <span className="text-sm font-semibold text-white">{sec.title}</span>
                    <span className="text-[10px] text-gray-500 bg-white/10 px-1.5 py-0.5 rounded-full">
                      {sec.content.length}
                    </span>
                  </div>
                  {expanded === sec.title
                    ? <ChevronUp size={14} className="text-gray-500" />
                    : <ChevronDown size={14} className="text-gray-500" />}
                </button>
                <AnimatePresence>
                  {expanded === sec.title && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 space-y-2 border-t border-white/5 pt-3">
                        {sec.content.map((item, i) => (
                          <div key={i} className="flex items-start gap-2.5 text-sm text-gray-300">
                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0"
                              style={{ background: sec.color }} />
                            {item}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}

            {/* Batch risk table */}
            {report.batchRisks.length > 0 && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-3">Batch Risk Summary</p>
                <div className="space-y-2">
                  {report.batchRisks.map(b => (
                    <div key={b.batch} className="flex items-center justify-between text-xs">
                      <span className="text-gray-300 font-medium">{b.batch}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-gray-400">{b.pct}%</span>
                        <span className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                          b.risk === "CRITICAL" ? "bg-red-500/20 text-red-300"     :
                          b.risk === "AT RISK"  ? "bg-amber-500/20 text-amber-300" :
                                                  "bg-emerald-500/20 text-emerald-300"
                        }`}>
                          {b.risk}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}