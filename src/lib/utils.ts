// src/lib/utils.ts
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function getStatusColor(status: string): string {
  switch (status) {
    case "FINAL_PRESENT": return "text-green-600";
    case "TEMP_PRESENT":  return "text-blue-500";
    case "FLAGGED":       return "text-amber-500";
    case "ABSENT":        return "text-red-500";
    default:              return "text-gray-400";
  }
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case "FINAL_PRESENT": return "Present ✅";
    case "TEMP_PRESENT":  return "Temp Present 🕐";
    case "FLAGGED":       return "Flagged ⚠️";
    case "ABSENT":        return "Absent ❌";
    default:              return "Pending…";
  }
}

export function calculateAttendancePercentage(present: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((present / total) * 100);
}

export function isAtRisk(percentage: number): boolean {
  return percentage < 75;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a   = document.createElement("a");
  a.href    = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}