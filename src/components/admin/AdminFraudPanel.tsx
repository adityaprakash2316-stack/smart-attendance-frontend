import { useState, useEffect } from "react";
import { AlertTriangle, Shield, RefreshCw, Eye } from "lucide-react";
import { getApiBase } from "@/lib/api";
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

export default function AdminFraudPanel() {
  const [records, setRecords] = useState<FraudRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const token = localStorage.getItem("token");

  const fetchFraudRecords = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/attendance/flagged`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setRecords(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load fraud records");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchFraudRecords(); }, []);

  const severityColor = (score: number) =>
    score >= 70 ? "bg-red-100 text-red-700 border-red-200"
    : score >= 40 ? "bg-amber-100 text-amber-700 border-amber-200"
    : "bg-gray-100 text-gray-500 border-gray-200";

  const severityLabel = (score: number) =>
    score >= 70 ? "High Risk" : score >= 40 ? "Suspicious" : "Low";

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
          { label: "Total Flagged",  value: records.length,                                      color: "text-red-600",   bg: "bg-red-50"   },
          { label: "High Risk",      value: records.filter(r => r.fraudScore >= 70).length,      color: "text-red-700",   bg: "bg-red-100"  },
          { label: "Suspicious",     value: records.filter(r => r.fraudScore >= 40 && r.fraudScore < 70).length, color: "text-amber-700", bg: "bg-amber-50" },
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
          {records.map(r => (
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}