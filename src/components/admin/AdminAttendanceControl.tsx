// src/components/admin/AdminAttendanceControl.tsx
import { ClipboardList } from "lucide-react";
import AttendanceFilterPanel from "@/components/AttendanceFilterPanel";

export default function AdminAttendanceControl() {
  const token = localStorage.getItem("token") || "";

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold flex items-center gap-2">
        <ClipboardList size={20} /> Attendance Records
      </h2>
      <AttendanceFilterPanel token={token} showExport={true} />
    </div>
  );
}