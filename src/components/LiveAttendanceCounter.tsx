// src/components/LiveAttendanceCounter.tsx
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Users, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { countAttendanceForSession } from "@/lib/api";

interface Props {
  sessionId: string | null;
  isActive:  boolean;
}

/** Safely parse whatever the API returns into a non-NaN integer >= 0 */
function safeCount(raw: unknown): number {
  if (raw === null || raw === undefined) return 0;
  // If the API returns { count: 5 } or { present: 5 } unwrap it
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const val = obj.count ?? obj.present ?? obj.total ?? 0;
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export default function LiveAttendanceCounter({ sessionId, isActive }: Props) {
  const [count,        setCount]        = useState(0);
  const [lastJoined,   setLastJoined]   = useState<string | null>(null);
  const [showJoinAnim, setShowJoinAnim] = useState(false);
  const prevRef = useRef(0);

  useEffect(() => {
    if (!sessionId) { setCount(0); prevRef.current = 0; return; }

    const tick = async () => {
      try {
        const raw = await countAttendanceForSession(sessionId);
        const num = safeCount(raw);

        if (num > prevRef.current && prevRef.current > 0) {
          setLastJoined("Student");
          setShowJoinAnim(true);
          setTimeout(() => setShowJoinAnim(false), 3000);
        }
        prevRef.current = num;
        setCount(num);
      } catch { /* ignore network errors */ }
    };

    tick();
    const id = setInterval(tick, 4000);
    return () => clearInterval(id);
  }, [sessionId]);

  // Always render a valid string so framer-motion never receives NaN as children
  const displayCount = String(count);

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-1.5">
        {isActive ? (
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-semibold text-green-600">Live</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-gray-400" />
            <span className="text-xs font-semibold text-gray-400">Ended</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50">
        <Users className="w-3.5 h-3.5 text-teal-600" />
        <AnimatePresence mode="popLayout">
          <motion.span
            key={displayCount}
            initial={{ y: -10, opacity: 0 }}
            animate={{ y: 0,   opacity: 1 }}
            exit={{    y: 10,  opacity: 0 }}
            className="text-sm font-bold text-teal-600 tabular-nums"
          >
            {displayCount}
          </motion.span>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showJoinAnim && lastJoined && (
          <motion.div
            initial={{ opacity: 0, x: 20, scale: 0.8 }}
            animate={{ opacity: 1, x: 0,  scale: 1 }}
            exit={{    opacity: 0, x: 20, scale: 0.8 }}
          >
            <Badge
              variant="outline"
              className="text-[10px] text-green-600 border-green-300 bg-green-50 gap-1"
            >
              <Radio className="w-3 h-3 animate-pulse" />
              {lastJoined} joined
            </Badge>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}