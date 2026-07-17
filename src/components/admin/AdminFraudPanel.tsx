import { useState, useEffect } from "react";
import { AlertTriangle, Shield, RefreshCw, Sparkles, Loader2, ChevronDown, ChevronUp, Gauge } from "lucide-react";
import { apiFetch, investigateFraud, getAllFraudInvestigations } from "@/lib/api";
import { toast } from "sonner";

interface FraudRecord {
  id: number;
  studentName: string;
  studentId: number;
  date: string;
  subject: string;
  fraudScore: number;
  fraudFlags: string;
  trustScore: number;
  batch: string;
}

interface FraudInvestigation {
  attendanceId: number;
  studentId: number;
  studentName: string;
  sessionId: number | null;
  riskVerdict: "CLEAR" | "LOW_CONCERN" | "SUSPICIOUS" | "HIGH_RISK";
  confidence: number;
  reasoning: string;
  recommendedAction: string;
  keyEvidence: string[];
  modelUsed: string;
  investigatedAt: string;
}

export default function AdminFraudPanel() {
  const [records, setRecords] = useState<FraudRecord[]>([]);
  const [investigations, setInvestigations] = useState<Record<number, FraudInvestigation>>({});
  const [investigating, setInvestigating] = useState<Set<number>>(new Set());
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);

  const fetchFraudRecords = async () => {
    setLoading(true);
    try {
      const [flagged, allInvestigations] = await Promise.all([
        apiFetch("/attendance/flagged"),
        getAllFraudInvestigations(),
      ]);

      setRecords(Array.isArray(flagged) ? flagged : []);

      const map: Record<number, FraudInvestigation> = {};
      (Array.isArray(allInvestigations) ? allInvestigations : []).forEach((inv: FraudInvestigation) => {
        map[inv.attendanceId] = inv;
      });
      setInvestigations(map);
    } catch {
      toast.error("Failed to load fraud records");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchFraudRecords(); }, []);

  const runInvestigation = async (attendanceId: number) => {
    setInvestigating(prev => new Set(prev).add(attendanceId));
    try {
      const result: FraudInvestigation = await investigateFraud(attendanceId);
      setInvestigations(prev => ({ ...prev, [attendanceId]: result }));
      setExpanded(prev => new Set(prev).add(attendanceId));
      toast.success("AI investigation complete");
    } catch (e) {
      toast.error("AI investigation failed — check the backend Groq key/logs");
    } finally {
      setInvestigating(prev => {
        const next = new Set(prev);
        next.delete(attendanceId);
        return next;
      });
    }
  };

  const toggleExpanded = (attendanceId: number) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(attendanceId)) next.delete(attendanceId);
      else next.add(attendanceId);
      return next;
    });
  };

  const severityColor = (score: number) =>
    score >= 70 ? "bg-red-100 text-red-700 border-red-200"
    : score >= 40 ? "bg-amber-100 text-amber-700 border-amber-200"
    : "bg-gray-100 text-gray-500 border-gray-200";

  const severityLabel = (score: number) =>
    score >= 70 ? "High Risk" : score >= 40 ? "Suspicious" : "Low";

  const verdictStyles: Record<string, { badge: string; border: string; bar: string }> = {
    CLEAR:        { badge: "bg-green-100 text-green-700",  border: "border-green-200",  bar: "bg-green-500" },
    LOW_CONCERN:  { badge: "bg-sky-100 text-sky-700",      border: "border-sky-200",    bar: "bg-sky-500" },
    SUSPICIOUS:   { badge: "bg-amber-100 text-amber-800",  border: "border-amber-300",  bar: "bg-amber-500" },
    HIGH_RISK:    { badge: "bg-red-100 text-red-800",      border: "border-red-300",    bar: "bg-red-600" },
  };

  const verdictLabel: Record<string, string> = {
    CLEAR: "Clear",
    LOW_CONCERN: "Low Concern",
    SUSPICIOUS: "Suspicious",
    HIGH_RISK: "High Risk",
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Shield size={22} className="text-red-500" /> Fraud Detection
        </h2>
        <button onClick={fetchFraudRecords}
          className="flex items-center gap-1.5 text-sm font-medium px-4 py-2 border rounded-xl hover:bg-gray-50 transition-all">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Flagged", value: records.length,                                                         color: "text-red-600",   bg: "bg-red-50"   },
          { label: "High Risk",     value: records.filter(r => r.fraudScore >= 70).length,                         color: "text-red-700",   bg: "bg-red-100"  },
          { label: "Suspicious",    value: records.filter(r => r.fraudScore >= 40 && r.fraudScore < 70).length,    color: "text-amber-700", bg: "bg-amber-50" },
        ].map(s => (
          <div key={s.label} className={`${s.bg} rounded-xl p-4 text-center`}>
            <p className={`text-3xl font-black ${s.color}`}>{s.value}</p>
            <p className="text-xs text-gray-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading fraud records…</div>
      ) : records.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <Shield size={40} className="mx-auto mb-3 opacity-20" />
          <p>No flagged check-ins detected.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map(r => {
            const investigation = investigations[r.id];
            const isInvestigating = investigating.has(r.id);
            const isExpanded = expanded.has(r.id);
            const vStyle = investigation ? verdictStyles[investigation.riskVerdict] : null;

            return (
              <div key={r.id}
                className={`border rounded-2xl p-4 ${severityColor(r.fraudScore)}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center font-bold text-gray-700 shrink-0">
                      {r.studentName?.[0]}
                    </div>
                    <div>
                      <p className="font-semibold">{r.studentName}</p>
                      <p className="text-xs opacity-70">{r.batch} · {r.subject} · {r.date}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/60">
                      {severityLabel(r.fraudScore)} ({r.fraudScore}/100)
                    </span>
                    <span className="text-xs opacity-60">Trust: {r.trustScore}%</span>
                  </div>
                </div>

                {/* Fraud flags */}
                {r.fraudFlags && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {r.fraudFlags.split(",").map((flag, i) => (
                      <span key={i}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/60">
                        <AlertTriangle size={10} /> {flag.trim()}
                      </span>
                    ))}
                  </div>
                )}

                {/* ── AI Fraud Investigation Agent ── */}
                <div className="mt-3 pt-3 border-t border-white/60">
                  {!investigation ? (
                    <button
                      onClick={() => runInvestigation(r.id)}
                      disabled={isInvestigating}
                      className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full
                                 bg-violet-600 text-white hover:bg-violet-700 transition-all disabled:opacity-60"
                    >
                      {isInvestigating
                        ? <><Loader2 size={12} className="animate-spin" /> Investigating…</>
                        : <><Sparkles size={12} /> Investigate with AI</>}
                    </button>
                  ) : (
                    <div className={`rounded-xl border ${vStyle?.border} bg-white/70 overflow-hidden`}>
                      <button
                        onClick={() => toggleExpanded(r.id)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <Sparkles size={14} className="text-violet-600" />
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${vStyle?.badge}`}>
                            {verdictLabel[investigation.riskVerdict] ?? investigation.riskVerdict}
                          </span>
                          <span className="text-[11px] text-gray-500 flex items-center gap-1">
                            <Gauge size={11} /> {investigation.confidence}% confidence
                          </span>
                        </div>
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 space-y-2.5">
                          {/* confidence bar */}
                          <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
                            <div
                              className={`h-full ${vStyle?.bar}`}
                              style={{ width: `${investigation.confidence}%` }}
                            />
                          </div>

                          <p className="text-sm text-gray-700 leading-relaxed">{investigation.reasoning}</p>

                          <div className="bg-gray-50 rounded-lg px-3 py-2">
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-0.5">
                              Recommended action
                            </p>
                            <p className="text-sm text-gray-800">{investigation.recommendedAction}</p>
                          </div>

                          {investigation.keyEvidence?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {investigation.keyEvidence.map((ev, i) => (
                                <span key={i}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5
                                             rounded-full bg-violet-50 text-violet-700 border border-violet-100">
                                  <Sparkles size={9} /> {ev}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-gray-400">
                              {investigation.modelUsed} · {new Date(investigation.investigatedAt).toLocaleString()}
                            </span>
                            <button
                              onClick={() => runInvestigation(r.id)}
                              disabled={isInvestigating}
                              className="flex items-center gap-1 text-[11px] font-semibold text-violet-600 hover:text-violet-800 disabled:opacity-60"
                            >
                              {isInvestigating
                                ? <><Loader2 size={11} className="animate-spin" /> Re-running…</>
                                : <><RefreshCw size={11} /> Re-investigate</>}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}