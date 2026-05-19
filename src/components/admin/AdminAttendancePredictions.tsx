import { useState, useEffect } from "react";
import { TrendingUp, TrendingDown, Minus, AlertTriangle, RefreshCw } from "lucide-react";
import { getApiBase } from "@/lib/api";
import { toast } from "sonner";

interface Prediction {
  studentId:     number;
  studentName:   string;
  batch:         string;
  currentPct:    number;
  predictedPct:  number;
  riskLevel:     "ON_TRACK" | "AT_RISK" | "CRITICAL";
  trend:         "IMPROVING" | "DECLINING" | "STABLE";
  sessionsLeft:  number;
  classesNeeded: number;
}

export default function AdminAttendancePredictions() {
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading]         = useState(true);
  const [filter, setFilter]           = useState<"ALL" | "CRITICAL" | "AT_RISK" | "ON_TRACK">("ALL");
  const token = localStorage.getItem("token");

  const fetchPredictions = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/attendance/predictions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPredictions(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load predictions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPredictions(); }, []);

  const filtered = predictions.filter(p =>
    filter === "ALL" || p.riskLevel === filter
  );

  const riskStyle = (level: string) => ({
    CRITICAL: {
      bg:    "bg-red-50 border-red-200",
      badge: "bg-red-100 text-red-700",
      bar:   "bg-red-400",
      count: "text-red-700",         // ← explicit dark count colour
    },
    AT_RISK: {
      bg:    "bg-amber-50 border-amber-200",
      badge: "bg-amber-100 text-amber-700",
      bar:   "bg-amber-400",
      count: "text-amber-700",       // ← explicit dark count colour
    },
    ON_TRACK: {
      bg:    "bg-emerald-50 border-emerald-200",
      badge: "bg-emerald-100 text-emerald-700",
      bar:   "bg-emerald-500",
      count: "text-emerald-700",     // ← explicit dark count colour
    },
  }[level] || { bg: "", badge: "", bar: "", count: "text-gray-800" });

  const TrendIcon = ({ trend }: { trend: string }) =>
    trend === "IMPROVING" ? <TrendingUp  size={14} className="text-emerald-500" /> :
    trend === "DECLINING" ? <TrendingDown size={14} className="text-red-500"    /> :
    <Minus size={14} className="text-gray-400" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <TrendingUp size={22} className="text-purple-600" /> Attendance Predictions
        </h2>
        <button onClick={fetchPredictions}
          className="flex items-center gap-1.5 text-sm font-medium px-4 py-2 border rounded-xl hover:bg-gray-50 transition-all">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        {(["CRITICAL", "AT_RISK", "ON_TRACK"] as const).map(level => {
          const count = predictions.filter(p => p.riskLevel === level).length;
          const s = riskStyle(level);
          return (
            <button key={level} onClick={() => setFilter(prev => prev === level ? "ALL" : level)}
              className={`${s.bg} border rounded-xl p-4 text-center transition-all ${filter === level ? "ring-2 ring-offset-1 ring-purple-400" : ""}`}>
              {/* count now has an explicit contrasting colour instead of inheriting */}
              <p className={`text-3xl font-black ${s.count}`}>{count}</p>
              <p className="text-xs text-gray-500 mt-1">{level.replace("_", " ")}</p>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-gray-400 text-center">
        Predictions based on current trajectory with ~20 sessions remaining. Click a card to filter.
      </p>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Calculating predictions…</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-400">No students match this filter.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map(p => {
            const s = riskStyle(p.riskLevel);
            return (
              <div key={p.studentId} className={`border rounded-2xl p-4 ${s.bg}`}>
                <div className="flex items-center justify-between gap-4 mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center font-bold text-gray-700 shrink-0">
                      {p.studentName?.[0]}
                    </div>
                    <div>
                      <p className="font-semibold">{p.studentName}</p>
                      <p className="text-xs text-gray-500">Batch {p.batch}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <TrendIcon trend={p.trend} />
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${s.badge}`}>
                      {p.riskLevel.replace("_", " ")}
                    </span>
                  </div>
                </div>

                {/* Current vs Predicted */}
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div className="bg-white/60 rounded-xl p-3 text-center">
                    <p className="text-xs text-gray-400">Current</p>
                    <p className={`text-2xl font-black ${p.currentPct < 75 ? "text-red-500" : "text-emerald-600"}`}>
                      {p.currentPct}%
                    </p>
                  </div>
                  <div className="bg-white/60 rounded-xl p-3 text-center">
                    <p className="text-xs text-gray-400">Predicted</p>
                    <p className={`text-2xl font-black ${p.predictedPct < 75 ? "text-red-500" : "text-emerald-600"}`}>
                      {p.predictedPct}%
                    </p>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>Predicted end-of-semester</span>
                    <span>75% threshold</span>
                  </div>
                  <div className="h-2 bg-white/60 rounded-full overflow-hidden relative">
                    <div className={`h-full rounded-full transition-all ${s.bar}`}
                      style={{ width: `${Math.min(p.predictedPct, 100)}%` }} />
                    {/* 75% marker */}
                    <div className="absolute top-0 bottom-0 w-px bg-gray-400/50" style={{ left: "75%" }} />
                  </div>
                </div>

                {/* Warning */}
                {p.classesNeeded > 0 && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg">
                    <AlertTriangle size={12} />
                    Needs {p.classesNeeded} consecutive classes to reach 75%
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}