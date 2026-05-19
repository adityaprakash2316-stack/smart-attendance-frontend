// src/components/AttendanceInsightsCard.tsx
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Brain, TrendingUp, TrendingDown, AlertTriangle, Loader2, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { fetchAttendanceAnalytics } from "@/lib/api";

interface InsightsData {
  totalRecords:    number;
  atRiskStudents:  { name: string; percentage: number }[];
  students:        { id: string; name: string; percentage: number }[];
  aiInsights:      { summary: string; predictions: string[]; recommendations: string[] } | null;
}

interface Props { studentId?: string; }

export default function AttendanceInsightsCard({ studentId }: Props) {
  const [data,    setData]    = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAttendanceAnalytics()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="bg-white rounded-xl shadow p-5 flex items-center justify-center h-40">
      <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
    </div>
  );

  if (!data) return null;

  const studentData  = studentId ? data.students?.find(s => s.id === studentId) : null;
  const isAtRisk     = studentData ? studentData.percentage < 75 : false;
  const predictedTrend = studentData
    ? studentData.percentage < 75 ? "declining" : studentData.percentage < 85 ? "stable" : "improving"
    : null;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-xl shadow p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Brain className="w-5 h-5 text-teal-600" />
        <h3 className="text-sm font-bold">AI Attendance Insights</h3>
        <Badge className="bg-teal-50 text-teal-700 border-0 text-[10px]">AI</Badge>
      </div>

      {studentData && (
        <div className={`p-3 rounded-lg border ${isAtRisk ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold">Your Attendance</span>
            <span className={`text-lg font-bold ${isAtRisk ? "text-red-600" : "text-green-600"}`}>
              {studentData.percentage}%
            </span>
          </div>
          <Progress value={studentData.percentage} className="h-2 mb-2" />
          <div className="flex items-center gap-2">
            {isAtRisk ? (
              <Badge variant="outline" className="text-red-500 border-red-300 text-[10px] gap-1">
                <AlertTriangle className="w-3 h-3" /> At Risk ⚠️
              </Badge>
            ) : (
              <Badge variant="outline" className="text-green-600 border-green-300 text-[10px] gap-1">
                <TrendingUp className="w-3 h-3" /> On Track
              </Badge>
            )}
            <span className="text-[10px] text-gray-500">
              {predictedTrend === "declining" && "Predicted to fall below 75% threshold"}
              {predictedTrend === "stable"    && "Attendance is steady — keep it up"}
              {predictedTrend === "improving" && "Great trend — attendance is strong"}
            </span>
          </div>
        </div>
      )}

      {!studentId && data.atRiskStudents.length > 0 && (
        <div className="space-y-2">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
            At-Risk Students ({data.atRiskStudents.length})
          </span>
          {data.atRiskStudents.slice(0, 5).map((s, i) => (
            <motion.div key={s.name} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-3 p-2 rounded-lg bg-red-50 border border-red-100">
              <div className="w-6 h-6 rounded-full bg-red-100 flex items-center justify-center">
                <span className="text-[10px] font-bold text-red-500">{s.name.charAt(0)}</span>
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-medium truncate block">{s.name}</span>
                <Progress value={s.percentage} className="h-1 mt-0.5" />
              </div>
              <span className="text-xs font-bold text-red-500">{s.percentage}%</span>
              <Badge variant="outline" className="text-red-500 border-red-300 text-[10px]">⚠️</Badge>
            </motion.div>
          ))}
        </div>
      )}

      {data.aiInsights && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500">{data.aiInsights.summary}</p>
          {data.aiInsights.predictions?.slice(0, 3).map((p, i) => (
            <div key={i} className="flex gap-1.5 items-start text-[10px]">
              <ArrowUpRight className="w-3 h-3 text-teal-600 mt-0.5 shrink-0" />
              <span>{p}</span>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}