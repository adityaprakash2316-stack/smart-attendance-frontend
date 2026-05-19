// src/components/HeartbeatIndicator.tsx
import { Heart, AlertTriangle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Props {
  status:              "ACTIVE" | "SUSPICIOUS" | "INACTIVE" | "IDLE";
  lastSent:            Date | null;
  consecutiveFailures: number;
}

export default function HeartbeatIndicator({ status, lastSent, consecutiveFailures }: Props) {
  const config = {
    ACTIVE:     { icon: Heart,         color: "text-green-600",  bg: "bg-green-50 border-green-200",  label: "Heartbeat Active",  animate: "animate-pulse" },
    SUSPICIOUS: { icon: AlertTriangle, color: "text-amber-500",  bg: "bg-amber-50 border-amber-200",  label: "Suspicious",        animate: "" },
    INACTIVE:   { icon: XCircle,       color: "text-red-500",    bg: "bg-red-50 border-red-200",      label: "Inactive",          animate: "" },
    IDLE:       { icon: Heart,         color: "text-gray-400",   bg: "bg-gray-50 border-gray-200",    label: "Not Started",       animate: "" },
  }[status];

  const Icon = config.icon;

  return (
    <div className={`flex items-center gap-2 p-2.5 rounded-lg border ${config.bg}`}>
      <Icon className={`w-4 h-4 ${config.color} ${config.animate}`} />
      <div className="flex-1 min-w-0">
        <span className={`text-xs font-medium ${config.color}`}>{config.label}</span>
        {lastSent && (
          <p className="text-[10px] text-gray-400">
            Last: {lastSent.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </p>
        )}
      </div>
      {consecutiveFailures > 0 && (
        <Badge variant="outline" className="text-[10px] text-red-500 border-red-300">
          {consecutiveFailures} fails
        </Badge>
      )}
    </div>
  );
}