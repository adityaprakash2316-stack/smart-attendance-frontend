// src/components/DashboardHeader.tsx
import { useState, useEffect } from "react";
import { LogOut, User, Moon, Sun } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import NotificationBell from "./NotificationBell";

interface Props {
  role: "student" | "teacher" | "admin";
  name: string;
  unreadCount?: number;
}

export default function DashboardHeader({ role, name, unreadCount }: Props) {
  const { logout } = useAuth();
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("darkMode");
    const isDark =
      saved === "true" ||
      (saved === null && window.matchMedia("(prefers-color-scheme: dark)").matches);

    setDarkMode(isDark);
    if (isDark) document.documentElement.classList.add("dark");
  }, []);

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    localStorage.setItem("darkMode", newMode.toString());

    if (newMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  const roleColors: Record<string, string> = {
    student: "bg-teal-600",
    teacher: "bg-blue-600",
    admin: "bg-purple-600",
  };

  const roleLabels: Record<string, string> = {
    student: "Student Portal",
    teacher: "Teacher Dashboard",
    admin: "Admin Panel",
  };

  return (
    <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">

        {/* Logo + Title */}
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl ${roleColors[role]} flex items-center justify-center shadow-inner`}
          >
            <span className="text-white text-xl font-bold">SA</span>
          </div>
          <div>
            <p className="text-lg font-bold text-gray-900 dark:text-white leading-none">
              Smart Attendance
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{roleLabels[role]}</p>
          </div>
        </div>

        {/* Right Side Controls */}
        <div className="flex items-center gap-4">

          {/* Dark Mode Toggle */}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleDarkMode}
            className="text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {darkMode ? <Sun size={20} /> : <Moon size={20} />}
          </Button>

          {/* Notification Bell with unreadCount */}
          <div className="relative">
            <NotificationBell />
            {unreadCount !== undefined && unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center pointer-events-none">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </div>

          {/* User Info */}
          <div className="flex items-center gap-3 bg-gray-50 dark:bg-gray-800 border dark:border-gray-700 rounded-2xl px-4 py-2">
            <div
              className={`w-8 h-8 rounded-full ${roleColors[role]} flex items-center justify-center`}
            >
              <User size={16} className="text-white" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-gray-900 dark:text-white truncate max-w-[140px]">
                {name}
              </p>
              <Badge
                className={`text-[10px] capitalize ${roleColors[role]} text-white border-0`}
              >
                {role}
              </Badge>
            </div>
          </div>

          {/* Logout */}
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950 gap-2"
          >
            <LogOut size={17} />
            <span className="hidden sm:inline">Logout</span>
          </Button>

        </div>
      </div>
    </header>
  );
}