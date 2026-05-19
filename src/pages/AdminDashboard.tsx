// src/pages/AdminDashboard.tsx
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Users, Shield, Radio, ClipboardList, FileText, Settings, BarChart2,
  UserCheck, Clock, AlertTriangle, TrendingUp, BookOpen, Calendar
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import DashboardHeader from "@/components/DashboardHeader";
import AdminUserManagement from "@/components/admin/AdminUserManagement";
import AdminAttendanceControl from "@/components/admin/AdminAttendanceControl";
import AdminAuditLogs from "@/components/admin/AdminAuditLogs";
import AdminSecurityMonitor from "@/components/admin/AdminSecurityMonitor";
import AdminSessionManagement from "@/components/admin/AdminSessionManagement";
import AdminSystemConfig from "@/components/admin/AdminSystemConfig";
import TimetablePanel from "@/components/TimetablePanel";
import AIChatWidget from "@/components/AIChatWidget";
import AdminAttendancePredictions from "@/components/admin/AdminAttendancePredictions";
import AdminFraudPanel            from "@/components/admin/AdminFraudPanel";
import { useAuth } from "@/hooks/use-auth";
import { getAllStudents, getAllTeachers, getAllAttendance, getAllSessions } from "@/lib/api";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer
} from "recharts";

type AdminTab = "users" | "attendance" | "sessions" | "security" | "audit" | "config" | "timetable" | "fraud" | "predictions";

const tabs: { id: AdminTab; label: string; icon: JSX.Element }[] = [
  { id: "users",      label: "Users",      icon: <Users size={16} /> },
  { id: "attendance", label: "Attendance", icon: <ClipboardList size={16} /> },
  { id: "sessions",   label: "Sessions",   icon: <Radio size={16} /> },
  { id: "timetable",  label: "Timetable",  icon: <Calendar size={16} /> },
  { id: "predictions", label: "Predictions", icon: <TrendingUp size={16} /> },
  { id: "security",   label: "Security",   icon: <Shield size={16} /> },
  { id: "fraud",      label: "Fraud",      icon: <Shield size={16} /> },
  { id: "audit",      label: "Audit Logs", icon: <FileText size={16} /> },
  { id: "config",     label: "Config",     icon: <Settings size={16} /> },
];

const COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b"];

export default function AdminDashboard() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    presentToday: 0,
    activeSessions: 0,
  });
  const [attendanceTrend, setAttendanceTrend] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        const [students, teachers, attendance, sessions] = await Promise.all([
          getAllStudents(),
          getAllTeachers(),
          getAllAttendance(),
          getAllSessions(),
        ]);

        const today = new Date().toISOString().split("T")[0];
        const presentToday = attendance.filter(
          (a: any) => a.date === today && a.finalStatus === "FINAL_PRESENT"
        ).length;

        setStats({
          totalStudents: students.length,
          totalTeachers: teachers.length,
          presentToday,
          activeSessions: sessions.filter((s: any) => s.active).length,
        });

        // Mock trend data (replace with real API later)
        setAttendanceTrend([
          { day: "Mon", present: 142, absent: 18 },
          { day: "Tue", present: 158, absent: 22 },
          { day: "Wed", present: 135, absent: 25 },
          { day: "Thu", present: 167, absent: 15 },
          { day: "Fri", present: 149, absent: 31 },
        ]);
      } catch (err) {
        console.error("Failed to load dashboard data", err);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  const adminName = profile?.name || "Administrator";

  const adminChatContext = JSON.stringify({
    totalStudents: stats.totalStudents,
    totalTeachers: stats.totalTeachers,
    presentToday:  stats.presentToday,
    activeSessions: stats.activeSessions,
    attendanceTrend,
  });

  const statCards: {
    title: string;
    value: number;
    icon: React.ElementType;
    color: string;
  }[] = [
    { title: "Total Students",  value: stats.totalStudents,  icon: Users,     color: "teal"   },
    { title: "Present Today",   value: stats.presentToday,   icon: UserCheck, color: "green"  },
    { title: "Active Sessions", value: stats.activeSessions, icon: Radio,     color: "blue"   },
    { title: "Total Teachers",  value: stats.totalTeachers,  icon: BookOpen,  color: "purple" },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <DashboardHeader role="admin" name={adminName} />

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <BarChart2 size={32} className="text-purple-600" /> Admin Panel
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Real-time overview of the system
          </p>
        </motion.div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {statCards.map((stat, i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
                <stat.icon className={`h-5 w-5 text-${stat.color}-600`} />
              </CardHeader>
              <CardContent>
                <div className="text-4xl font-bold">{stat.value}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Attendance Trend Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp size={20} /> Attendance Trend (This Week)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={attendanceTrend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="present"
                  stroke="#10b981"
                  strokeWidth={3}
                  name="Present"
                />
                <Line
                  type="monotone"
                  dataKey="absent"
                  stroke="#ef4444"
                  strokeWidth={2}
                  name="Absent"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Tab Navigation */}
        <div className="flex gap-1 bg-white dark:bg-gray-900 border rounded-xl p-1.5 shadow-sm overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-purple-600 text-white shadow"
                  : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              }`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow p-6 min-h-[500px]">
          {activeTab === "users"      && <AdminUserManagement />}
          {activeTab === "attendance" && <AdminAttendanceControl />}
          {activeTab === "sessions"   && <AdminSessionManagement />}
          {activeTab === "timetable"  && (
            <TimetablePanel
              teacherId="admin"
              token={localStorage.getItem("token") || ""}
              readOnly={false}
            />
          )}
          {activeTab === "predictions" && <AdminAttendancePredictions />}
          {activeTab === "security"   && <AdminSecurityMonitor />}
          {activeTab === "fraud"      && <AdminFraudPanel />}
          {activeTab === "audit"      && <AdminAuditLogs />}
          {activeTab === "config"     && <AdminSystemConfig />}
        </div>

        <AIChatWidget context={adminChatContext} role="admin" userName={adminName} />
      </main>
    </div>
  );
}