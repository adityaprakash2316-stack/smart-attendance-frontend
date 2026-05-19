// src/pages/AnalyticsDashboard.tsx
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { BarChart2, TrendingUp, Users, AlertTriangle, Download, RefreshCw, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import DashboardHeader from "@/components/DashboardHeader";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip,
  CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import { fetchAttendanceAnalytics, exportAttendanceExcel } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { downloadBlob } from "@/lib/utils";
import { toast } from "sonner";

const COLORS = ["#0d9488", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function AnalyticsDashboard() {
  const { profile } = useAuth();
  const storedTeacher = JSON.parse(localStorage.getItem("teacher") || "{}");
  const name = profile?.name ?? storedTeacher?.name ?? "Teacher";

  const [data,    setData]    = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = () => {
    setLoading(true);
    fetchAttendanceAnalytics()
      .then(setData)
      .catch(() => toast.error("Failed to load analytics"))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const handleExport = async () => {
    try {
      const blob = await exportAttendanceExcel();
      downloadBlob(blob, `attendance-${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success("Excel exported");
    } catch { toast.error("Export failed"); }
  };

  const pieData = data?.subjects?.map((s: any) => ({
    name: s.subject,
    value: s.present,
  })) ?? [];

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardHeader role="teacher" name={name} />
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BarChart2 size={24} className="text-teal-600" /> Analytics Dashboard
            </h1>
            <p className="text-gray-500 text-sm mt-1">Attendance insights and trends</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={fetchData} variant="outline" size="sm" className="gap-1.5">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
            <Button onClick={handleExport} size="sm" className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
              <Download size={14} /> Export Excel
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-16 text-gray-400">Loading analytics...</div>
        ) : data ? (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "Total Records",   value: data.totalRecords,   color: "bg-teal-600"   },
                { label: "Total Present",   value: data.totalPresent,   color: "bg-green-500"  },
                { label: "Total Absent",    value: data.totalAbsent,    color: "bg-red-400"    },
                { label: "Overall %",       value: `${data.overallPercentage}%`, color: data.overallPercentage >= 75 ? "bg-teal-600" : "bg-orange-500" },
              ].map((card, i) => (
                <motion.div key={card.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className={`${card.color} rounded-xl p-5 text-white shadow`}>
                  <p className="text-sm opacity-80">{card.label}</p>
                  <h2 className="text-2xl font-bold mt-1">{card.value}</h2>
                </motion.div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* Daily trend */}
              <div className="bg-white rounded-xl shadow p-5">
                <h3 className="font-semibold mb-4 flex items-center gap-2">
                  <TrendingUp size={16} className="text-teal-600" /> Daily Attendance
                </h3>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={data.daily?.slice(-14) ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }}
                      tickFormatter={d => d?.split("-").slice(1).join("/")} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="present" stroke="#0d9488" strokeWidth={2} dot={{ r: 3 }} name="Present" />
                    <Line type="monotone" dataKey="absent"  stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} name="Absent" />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Subject breakdown */}
              <div className="bg-white rounded-xl shadow p-5">
                <h3 className="font-semibold mb-4 flex items-center gap-2">
                  <BookOpen size={16} className="text-teal-600" /> Subject Breakdown
                </h3>
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label>
                        {pieData.map((_: any, i: number) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-gray-400 text-sm py-12">No subject data</p>
                )}
              </div>
            </div>

            {/* At-risk students */}
            {data.atRiskStudents?.length > 0 && (
              <div className="bg-white rounded-xl shadow p-5">
                <h3 className="font-semibold mb-4 flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-500" /> At-Risk Students
                  <Badge className="bg-amber-100 text-amber-700 text-xs">{data.atRiskStudents.length}</Badge>
                </h3>
                <div className="space-y-3">
                  {data.atRiskStudents.map((s: any) => (
                    <div key={s.id} className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center">
                        <span className="text-xs font-bold text-red-500">{s.name?.charAt(0)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium truncate">{s.name}</span>
                          <span className="text-red-500 font-semibold">{s.percentage}%</span>
                        </div>
                        <Progress value={s.percentage} className="h-1.5" />
                      </div>
                      <Badge className="text-[10px] bg-red-100 text-red-600">At Risk</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Student table */}
            <div className="bg-white rounded-xl shadow p-5">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <Users size={16} className="text-teal-600" /> All Students
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-400">
                      <th className="pb-2 font-medium">Student</th>
                      <th className="pb-2 font-medium">Total</th>
                      <th className="pb-2 font-medium">Present</th>
                      <th className="pb-2 font-medium">%</th>
                      <th className="pb-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(data.students ?? []).map((s: any) => (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="py-2.5 font-medium">{s.name}</td>
                        <td className="py-2.5 text-gray-500">{s.total}</td>
                        <td className="py-2.5 text-gray-500">{s.verified}</td>
                        <td className="py-2.5">
                          <span className={`font-semibold ${s.percentage < 75 ? "text-red-500" : "text-teal-700"}`}>
                            {s.percentage}%
                          </span>
                        </td>
                        <td className="py-2.5">
                          <Badge className={`text-[10px] ${s.percentage < 75 ? "bg-red-100 text-red-600" : "bg-green-100 text-green-700"}`}>
                            {s.percentage < 75 ? "At Risk" : "Safe"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="text-center py-16 text-gray-400">No analytics data available</div>
        )}
      </main>
    </div>
  );
}