// src/components/GeofenceTimer.tsx
//
// Updated for Neural Trust Core:
//  - Full cyberpunk dark styling (matches NeuralCheckIn panel aesthetic)
//  - Exposes onSignalUpdate callback so parent can read geofence accuracy
//    + RSSI as live signal inputs for TrustBreakdownPanel / useSignalCollection
//  - Retains original props interface for backwards compatibility
//  - Animated progress bar with glow, scan line, corner brackets
//  - Three zones: check-in → halfway → full present

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2 } from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

export interface GeofenceSignalUpdate {
  /** Distance in metres from session centre (0 if coords unavailable) */
  distanceMeters:  number;
  /** Whether the student is inside the geofence radius */
  insideGeofence:  boolean;
  /** Estimated RSSI in dBm (from navigator or injected) */
  averageRssi:     number;
  /** Elapsed seconds in session */
  elapsedSeconds:  number;
}

interface Props {
  // ── Original props (backwards-compatible) ─────────────────────────────
  sessionStartTime: string;
  minStaySeconds:   number;
  isActive:         boolean;
  onComplete?:      () => void;

  // ── NEW: signal output props ───────────────────────────────────────────
  /** Called every tick with live signal data for useSignalCollection */
  onSignalUpdate?:  (update: GeofenceSignalUpdate) => void;
  /** Distance from session centre in metres (from parent / useGeolocation) */
  distanceMeters?:  number;
  /** Whether inside geofence (from parent) */
  insideGeofence?:  boolean;
  /** RSSI value to display and forward (from useNetworkInfo) */
  averageRssi?:     number;

  // ── NEW: style variant ─────────────────────────────────────────────────
  /** "neural" = dark cyberpunk panel (default) | "classic" = original light card */
  variant?: "neural" | "classic";

  /** Show as flagged/partial (amber) vs clean (cyan) */
  flagged?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ══════════════════════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════════════════════

export default function GeofenceTimer({
  sessionStartTime,
  minStaySeconds,
  isActive,
  onComplete,
  onSignalUpdate,
  distanceMeters = 0,
  insideGeofence = true,
  averageRssi    = -65,
  variant        = "neural",
  flagged        = false,
}: Props) {
  const [elapsed,     setElapsed]     = useState(0);
  const completedRef                  = useRef(false);

  // ── Tick ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!isActive) return;
    completedRef.current = false;

    const startMs = new Date(sessionStartTime).getTime();

    const tick = () => {
      const secs = Math.floor((Date.now() - startMs) / 1000);
      setElapsed(secs);

      // Forward signal update to parent every tick
      onSignalUpdate?.({
        distanceMeters,
        insideGeofence,
        averageRssi,
        elapsedSeconds: secs,
      });

      if (secs >= minStaySeconds && !completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    };

    tick();
    const id = setInterval(tick, 1_000);
    return () => clearInterval(id);
  }, [isActive, sessionStartTime, minStaySeconds]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived ───────────────────────────────────────────────────────────────

  const progress   = Math.min(100, (elapsed / minStaySeconds) * 100);
  const remaining  = Math.max(0, minStaySeconds - elapsed);
  const completed  = elapsed >= minStaySeconds;

  // ── Classic variant (original light card — unchanged) ─────────────────────

  if (variant === "classic") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`p-3 rounded-lg border ${
          completed
            ? "border-green-200 bg-green-50"
            : "border-teal-200 bg-teal-50"
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-semibold ${completed ? "text-green-700" : "text-teal-700"}`}>
              Session Progress
            </span>
          </div>
          <span className={`text-xs font-mono font-semibold ${completed ? "text-green-600" : "text-teal-600"}`}>
            {completed ? "✓ Complete" : `${formatTime(remaining)} remaining`}
          </span>
        </div>
        <div className="h-2 bg-white/60 rounded-full overflow-hidden mb-1.5">
          <motion.div
            className={`h-full rounded-full ${completed ? "bg-green-500" : "bg-teal-500"}`}
            animate={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-gray-500">
          <span>Time in session: {formatTime(elapsed)}</span>
          <span>Required: {formatTime(minStaySeconds)}</span>
        </div>
      </motion.div>
    );
  }

  // ── Neural variant (cyberpunk) ─────────────────────────────────────────────

  const accentColor = completed ? "#00ff88" : flagged ? "#ff6600" : "#00e5ff";
  const trackColor  = completed
    ? "rgba(0,255,136,0.06)"
    : flagged
    ? "rgba(255,102,0,0.08)"
    : "rgba(0,229,255,0.06)";
  const borderColor = completed
    ? "rgba(0,255,136,0.25)"
    : flagged
    ? "rgba(255,102,0,0.2)"
    : "rgba(0,229,255,0.15)";

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="relative rounded-xl overflow-hidden"
      style={{ background: trackColor, border: `1px solid ${borderColor}` }}
    >
      {/* Top glow bar */}
      <div
        className="absolute top-0 left-0 right-0 h-px"
        style={{
          background: `linear-gradient(90deg, transparent, ${accentColor}88, transparent)`,
        }}
      />

      {/* Corner brackets */}
      {(["top-1.5 left-1.5", "top-1.5 right-1.5", "bottom-1.5 left-1.5", "bottom-1.5 right-1.5"] as const).map(
        (pos, i) => (
          <div
            key={i}
            className={`absolute w-2.5 h-2.5 ${pos}`}
            style={{
              borderTop:    i < 2 ? `1px solid ${accentColor}55` : "none",
              borderBottom: i >= 2 ? `1px solid ${accentColor}55` : "none",
              borderLeft:   i % 2 === 0 ? `1px solid ${accentColor}55` : "none",
              borderRight:  i % 2 !== 0 ? `1px solid ${accentColor}55` : "none",
            }}
          />
        )
      )}

      {/* Scan line */}
      <motion.div
        className="absolute left-0 right-0 h-px pointer-events-none"
        style={{ background: `${accentColor}22` }}
        animate={{ top: ["0%", "100%"] }}
        transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
      />

      <div className="p-3 space-y-2.5">

        {/* Header row */}
        <div className="flex items-center justify-between">
          <span
            className="text-xs font-mono font-bold tracking-widest uppercase flex items-center gap-1.5"
            style={{ color: accentColor, textShadow: `0 0 6px ${accentColor}` }}
          >
            {/* Pulse dot */}
            <motion.span
              className="inline-block w-1.5 h-1.5 rounded-full"
              style={{ background: accentColor, boxShadow: `0 0 4px ${accentColor}` }}
              animate={completed ? { opacity: 1 } : { opacity: [1, 0.3, 1] }}
              transition={{ duration: 1, repeat: completed ? 0 : Infinity }}
            />
            {completed ? "Signal Locked" : "Heartbeat Active"}
          </span>

          <span
            className="text-xs font-mono"
            style={{ color: accentColor }}
          >
            {completed ? "✓ CONFIRMED" : `${formatTime(remaining)} left`}
          </span>
        </div>

        {/* Progress bar */}
        <div
          className="h-1.5 rounded-full overflow-hidden"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          <motion.div
            className="h-full rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ ease: "linear", duration: 0.5 }}
            style={{
              background: `linear-gradient(90deg, ${accentColor}44, ${accentColor})`,
              boxShadow:  `0 0 6px ${accentColor}88`,
            }}
          />
        </div>

        {/* Footer row — timestamps + geofence status */}
        <div
          className="flex items-center justify-between text-[10px] font-mono"
          style={{ color: "rgba(150,150,180,0.55)" }}
        >
          <span>Elapsed: {formatTime(elapsed)}</span>

          {/* Geofence pill */}
          <span
            className="px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider"
            style={{
              background: insideGeofence
                ? "rgba(0,255,136,0.1)"
                : "rgba(255,68,68,0.1)",
              border: `1px solid ${insideGeofence ? "rgba(0,255,136,0.3)" : "rgba(255,68,68,0.3)"}`,
              color:  insideGeofence ? "#00ff88" : "#ff4444",
            }}
          >
            {insideGeofence
              ? distanceMeters > 0
                ? `⬡ ${Math.round(distanceMeters)}m`
                : "⬡ IN ZONE"
              : "⚠ OUT OF ZONE"}
          </span>

          <span>
            {completed
              ? <span style={{ color: "#00ff88" }}>Full Present</span>
              : formatTime(minStaySeconds)}
          </span>
        </div>

        {/* RSSI + completion confirmed row */}
        <AnimatePresence>
          {(averageRssi !== 0 || completed) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center justify-between"
            >
              {averageRssi !== 0 && (
                <span
                  className="text-[10px] font-mono"
                  style={{ color: "rgba(150,150,180,0.45)" }}
                >
                  RSSI {averageRssi} dBm
                </span>
              )}
              {completed && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-1 ml-auto"
                >
                  <CheckCircle2 size={11} style={{ color: "#00ff88" }} />
                  <span
                    className="text-[10px] font-mono font-bold tracking-wider"
                    style={{ color: "#00ff88", textShadow: "0 0 6px #00ff88" }}
                  >
                    ATTENDANCE CONFIRMED
                  </span>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </motion.div>
  );
}