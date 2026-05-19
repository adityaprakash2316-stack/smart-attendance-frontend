// src/components/TimetableWeeklyView.tsx
import { Clock, MapPin, BookOpen, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteTimetableEntry } from "@/lib/api";
import { toast } from "sonner";

interface TimetableEntry {
  id:        number;
  subject:   string;
  classroom: string;
  batch:     string;
  semester:  string;
  dayOfWeek: string;
  startTime: string;
  endTime:   string;
}

interface Props {
  entries:   TimetableEntry[];
  onRefresh: () => void;
  showDelete?: boolean;
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DAY_LABELS: Record<string, string> = {
  MON: "Monday", TUE: "Tuesday", WED: "Wednesday",
  THU: "Thursday", FRI: "Friday", SAT: "Saturday",
};

const COLORS = [
  "bg-teal-50 border-teal-200 text-teal-800",
  "bg-blue-50 border-blue-200 text-blue-800",
  "bg-purple-50 border-purple-200 text-purple-800",
  "bg-amber-50 border-amber-200 text-amber-800",
  "bg-rose-50 border-rose-200 text-rose-800",
  "bg-green-50 border-green-200 text-green-800",
];

export default function TimetableWeeklyView({ entries, onRefresh, showDelete = false }: Props) {
  const byDay: Record<string, TimetableEntry[]> = {};
  DAYS.forEach(d => { byDay[d] = []; });
  entries.forEach(e => {
    const day = e.dayOfWeek?.toUpperCase();
    if (byDay[day]) byDay[day].push(e);
    else byDay[day] = [e];
  });

  // Color map by subject
  const subjectColors: Record<string, string> = {};
  let colorIdx = 0;
  entries.forEach(e => {
    if (!subjectColors[e.subject]) {
      subjectColors[e.subject] = COLORS[colorIdx % COLORS.length];
      colorIdx++;
    }
  });

  const handleDelete = async (id: number) => {
    try {
      await deleteTimetableEntry(id);
      onRefresh();
      toast.success("Entry deleted");
    } catch { toast.error("Failed to delete"); }
  };

  const activeDays = DAYS.filter(d => byDay[d]?.length > 0);

  if (activeDays.length === 0) {
    return (
      <div className="text-center py-8 text-gray-400">
        <BookOpen size={32} className="mx-auto mb-2 opacity-30" />
        <p className="text-sm">No timetable entries yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {activeDays.map(day => (
        <div key={day} className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <div className="bg-teal-600 px-4 py-2 flex items-center justify-between">
            <span className="text-white font-semibold text-sm">{DAY_LABELS[day]}</span>
            <Badge className="bg-white/20 text-white text-xs border-0">{byDay[day].length} classes</Badge>
          </div>
          <div className="p-3 space-y-2">
            {byDay[day]
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
              .map(entry => (
                <div key={entry.id}
                  className={`flex items-center justify-between border rounded-lg px-3 py-2.5 ${subjectColors[entry.subject] || COLORS[0]}`}>
                  <div className="flex items-center gap-3">
                    <BookOpen size={14} />
                    <div>
                      <p className="font-semibold text-sm">{entry.subject}</p>
                      <div className="flex items-center gap-3 text-xs opacity-75 mt-0.5">
                        <span className="flex items-center gap-1"><Clock size={10} /> {entry.startTime} – {entry.endTime}</span>
                        <span className="flex items-center gap-1"><MapPin size={10} /> {entry.classroom}</span>
                        {entry.batch && <span>Batch: {entry.batch}</span>}
                      </div>
                    </div>
                  </div>
                  {showDelete && (
                    <button onClick={() => handleDelete(entry.id)}
                      className="opacity-50 hover:opacity-100 transition-opacity">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}