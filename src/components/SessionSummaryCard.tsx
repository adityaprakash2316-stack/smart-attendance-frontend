// src/components/SessionSummaryCard.tsx
import { Users, Clock, MapPin, Wifi, CheckCircle2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface Props {
  subject:    string;
  classroom:  string;
  batch:      string;
  present:    number;
  total:      number;
  startTime?: string;
  radius?:    number;
  wifiLocked?: boolean;
}

export default function SessionSummaryCard({ subject, classroom, batch, present, total, startTime, radius, wifiLocked }: Props) {
  const pct = total > 0 ? Math.round((present / total) * 100) : 0;

  return (
    <div className="bg-white border rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-bold text-base">{subject}</h3>
          <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
            <span className="flex items-center gap-1"><MapPin size={11} /> {classroom}</span>
            <span>Batch: {batch}</span>
            {startTime && (
              <span className="flex items-center gap-1">
                <Clock size={11} /> {new Date(startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge className={`text-xs ${pct >= 75 ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
            {pct}% present
          </Badge>
          {wifiLocked && (
            <Badge className="text-[10px] bg-teal-100 text-teal-700">🔒 WiFi</Badge>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 size={14} className="text-green-500" />
          <span className="font-semibold text-green-700">{present}</span>
          <span className="text-gray-400">present</span>
        </div>
        <div className="flex items-center gap-1.5">
          <XCircle size={14} className="text-red-400" />
          <span className="font-semibold text-red-500">{total - present}</span>
          <span className="text-gray-400">absent</span>
        </div>
        <div className="flex items-center gap-1.5 ml-auto">
          <Users size={14} className="text-gray-400" />
          <span className="text-gray-600">{total} total</span>
        </div>
      </div>

      <Progress value={pct} className="h-2" />
    </div>
  );
}