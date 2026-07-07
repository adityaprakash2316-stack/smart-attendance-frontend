// src/components/GeofenceStatusBadge.tsx
//
// Cyberpunk live distance badge shown inside NeuralCheckIn while the
// heartbeat timer is active (sessionStatus === "temporary").
// Receives data from useLocationHeartbeat and renders:
//   • Green  — inside geofence, distance shown
//   • Amber  — outside geofence, countdown to flag
//   • Red    — GPS off or flagged

import { motion, AnimatePresence } from "framer-motion";
import { MapPin, WifiOff, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { HeartbeatStatus } from "@/hooks/useLocationHeartbeat";

interface Props {
  status:          HeartbeatStatus;
  distanceMeters:  number | null;
  insideGeofence:  boolean;
  pingCount:       number;
  lastError:       string | null;
  /** Seconds the student has been out of geofence (tracked by parent) */
  outSeconds?:     number;
  /** Threshold in seconds before flagging (default 600 = 10 min) */
  thresholdSeconds?: number;
}

function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)}m`;
  return `${(m / 1000).toFixed(1)}km`;
}

function formatCountdown(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function GeofenceStatusBadge({
  status,
  distanceMeters,
  insideGeofence,
  pingCount,
  lastError,
  outSeconds     = 0,
  thresholdSeconds = 600,
}: Props) {

  const remaining = Math.max(0, thresholdSeconds - outSeconds);
  const outPct    = Math.min(100, (outSeconds / thresholdSeconds) * 100);

  // ── Colour config per status ───────────────────────────────────────────

  const cfg = {
    idle:    { color: "#555577", bg: "rgba(80,80,120,0.08)",  border: "rgba(80,80,120,0.2)"  },
    active:  { color: "#00ff88", bg: "rgba(0,255,136,0.07)", border: "rgba(0,255,136,0.25)" },
    out:     { color: "#ffaa00", bg: "rgba(255,170,0,0.08)", border: "rgba(255,170,0,0.25)"  },
    gps_off: { color: "#ff4444", bg: "rgba(255,68,68,0.08)", border: "rgba(255,68,68,0.25)"  },
    flagged: { color: "#ff0000", bg: "rgba(255,0,0,0.1)",    border: "rgba(255,0,0,0.35)"    },
    error:   { color: "#ff4444", bg: "rgba(255,68,68,0.06)", border: "rgba(255,68,68,0.2)"   },
  }[status] ?? { color: "#555577", bg: "rgba(80,80,120,0.08)", border: "rgba(80,80,120,0.2)" };

  return (
    <AnimatePresence>
      <motion.div
        key={status}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative rounded-xl overflow-hidden"
        style={{ background: cfg.bg, border: `1px solid ${cfg.border}` }}
      >
        {/* Top glow line */}
        <div
          className="absolute top-0 left-0 right-0 h-px"
          style={{
            background: `linear-gradient(90deg, transparent, ${cfg.color}88, transparent)`,
          }}
        />

        <div className="p-3 space-y-2">

          {/* ── Header row ── */}
          <div className="flex items-center justify-between">
            <span
              className="flex items-center gap-1.5 text-xs font-mono font-bold tracking-widest uppercase"
              style={{ color: cfg.color, textShadow: `0 0 6px ${cfg.color}` }}
            >
              {status === "active"  && <><CheckCircle2 size={11} /> In Zone</>}
              {status === "out"     && <><AlertTriangle size={11} /> Out of Zone</>}
              {status === "gps_off" && <><WifiOff size={11} /> GPS Offline</>}
              {status === "flagged" && <><AlertTriangle size={11} /> Geo Flagged</>}
              {status === "idle"    && <><MapPin size={11} /> Awaiting GPS</>}
              {status === "error"   && <><AlertTriangle size={11} /> Ping Error</>}
            </span>

            {/* Distance pill */}
            {distanceMeters !== null && (
              <span
                className="text-[10px] font-mono px-2 py-0.5 rounded-full"
                style={{
                  background: `${cfg.color}14`,
                  border:     `1px solid ${cfg.color}33`,
                  color:      cfg.color,
                }}
              >
                <MapPin size={8} className="inline mr-0.5" />
                {formatDistance(distanceMeters)}
              </span>
            )}
          </div>

          {/* ── Out-of-zone countdown bar ── */}
          {(status === "out" || status === "gps_off") && outSeconds > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono"
                   style={{ color: "rgba(150,150,180,0.6)" }}>
                <span>Time out of zone</span>
                <span style={{ color: remaining < 120 ? "#ff4444" : cfg.color }}>
                  {remaining > 0
                    ? `⚠ ${formatCountdown(remaining)} until flagged`
                    : "Flagging now…"}
                </span>
              </div>
              <div className="h-1 rounded-full overflow-hidden"
                   style={{ background: "rgba(255,255,255,0.06)" }}>
                <motion.div
                  className="h-full rounded-full"
                  animate={{ width: `${outPct}%` }}
                  style={{
                    background: `linear-gradient(90deg, ${cfg.color}44, ${cfg.color})`,
                    boxShadow:  `0 0 4px ${cfg.color}88`,
                  }}
                />
              </div>
            </div>
          )}

          {/* ── Flagged message ── */}
          {status === "flagged" && (
            <p className="text-[10px] font-mono" style={{ color: "rgba(255,100,100,0.8)" }}>
              You have been marked absent — GPS left zone for {Math.round(outSeconds / 60)} min.
              Contact your teacher to resolve.
            </p>
          )}

          {/* ── GPS off message ── */}
          {status === "gps_off" && (
            <p className="text-[10px] font-mono" style={{ color: "rgba(200,150,150,0.7)" }}>
              Enable GPS to prevent automatic absence marking.
            </p>
          )}

          {/* ── Error ── */}
          {status === "error" && lastError && (
            <p className="text-[10px] font-mono" style={{ color: "rgba(200,100,100,0.7)" }}>
              {lastError}
            </p>
          )}

          {/* ── Ping counter ── */}
          {pingCount > 0 && (
            <div className="flex items-center justify-end gap-1">
              <motion.span
                className="inline-block w-1 h-1 rounded-full"
                style={{ background: cfg.color }}
                animate={{ opacity: [1, 0.2, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              <span className="text-[9px] font-mono"
                    style={{ color: "rgba(150,150,180,0.4)" }}>
                {pingCount} ping{pingCount !== 1 ? "s" : ""} sent
              </span>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}