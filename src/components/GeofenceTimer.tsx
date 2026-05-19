// src/components/GeofenceTimer.tsx
import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Clock, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface Props {
  sessionStartTime: string;
  minStaySeconds:   number;
  isActive:         boolean;
  onComplete?:      () => void;
}

export default function GeofenceTimer({ sessionStartTime, minStaySeconds, isActive, onComplete }: Props) {
  const [elapsed,      setElapsed]   = useState(0);
  const completedRef = useRef(false);

  const formatTime = useCallback((secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const startMs = new Date(sessionStartTime).getTime();

    const tick = () => {
      const secs = Math.floor((Date.now() - startMs) / 1000);
      setElapsed(secs);
      if (secs >= minStaySeconds && !completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isActive, sessionStartTime, minStaySeconds]);

  const progress   = Math.min(100, (elapsed / minStaySeconds) * 100);
  const remaining  = Math.max(0, minStaySeconds - elapsed);
  const completed  = elapsed >= minStaySeconds;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`p-3 rounded-lg border ${completed ? "border-green-200 bg-green-50" : "border-teal-200 bg-teal-50"}`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Clock className={`w-4 h-4 ${completed ? "text-green-600" : "text-teal-600"}`} />
          <span className="text-xs font-semibold">Session Progress</span>
        </div>
        <Badge variant="outline" className={`text-[10px] ${completed ? "text-green-600 border-green-300" : "text-teal-600 border-teal-300"}`}>
          {completed
            ? <><CheckCircle2 className="w-3 h-3 mr-1" /> Complete</>
            : <>{formatTime(remaining)} remaining</>}
        </Badge>
      </div>

      <Progress value={progress} className="h-2 mb-1.5" />

      <div className="flex justify-between text-[10px] text-gray-500">
        <span>Time in session: {formatTime(elapsed)}</span>
        <span>Required: {formatTime(minStaySeconds)}</span>
      </div>
    </motion.div>
  );
}