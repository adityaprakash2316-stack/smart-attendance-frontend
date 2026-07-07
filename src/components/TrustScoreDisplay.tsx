// src/components/TrustScoreDisplay.tsx
//
// Cyberpunk rebuild — drop-in replacement for the old TrustScoreDisplay.
// Composes NeuralTrustMeter + TrustBreakdownPanel + NeuralCoreAlert.
// Props are intentionally backwards-compatible with the old interface so
// no call-site changes are needed in StudentDashboard / other consumers.

import { motion, AnimatePresence } from "framer-motion";
import NeuralTrustMeter, { getTrustLevel } from "./NeuralTrustMeter";
import TrustBreakdownPanel                 from "./TrustBreakdownPanel";
import NeuralCoreAlert                     from "./NeuralCoreAlert";

// ── Types ──────────────────────────────────────────────────────────────────

interface ScoreBreakdown {
  total:     number;
  gps:       number;
  wifi:      number;
  wifiPeers: number;
  mesh:      number;
  rssi:      number;
  face?:     number;   // biometric ghost (0-8)
  pattern?:  number;   // pattern shadow  (0-5)
}

interface Props {
  breakdown:     ScoreBreakdown;
  sessionStatus: "idle" | "temporary" | "final";
  // Optional Neural Core fields from the server response
  trustLevel?:   string;   // e.g. "PURE_SIGNAL"
  explanation?:  string;   // natural-language explanation from TrustScoringService
  // Whether to render the meter in a compact form (no outer glow panel)
  compact?:      boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function statusLabel(breakdown: ScoreBreakdown, sessionStatus: Props["sessionStatus"]): string {
  if (sessionStatus === "final")     return "Attendance Confirmed";
  if (breakdown.total >= 95)         return "Pure Signal";
  if (breakdown.total >= 80)         return "Stable Link";
  if (breakdown.total >= 60)         return "Fluctuating Entity";
  if (breakdown.total >= 40)         return "Ghost Warning";
  return "Anomaly Detected";
}

function defaultExplanation(breakdown: ScoreBreakdown, sessionStatus: Props["sessionStatus"]): string {
  if (sessionStatus === "final")
    return "Full session completed. Identity token locked on chain.";
  if (breakdown.total >= 95)
    return "All signals nominal. Identity fully confirmed. Cleared for entry.";
  if (breakdown.total >= 80)
    return "Identity stable. Primary signals verified.";
  if (breakdown.total >= 60) {
    const weak: string[] = [];
    if (breakdown.gps      === 0) weak.push("Spatial Anchor offline");
    if (breakdown.wifi     === 0) weak.push("Network Link absent");
    if (breakdown.mesh     === 0) weak.push("Mesh Pulse undetected");
    return weak.length
      ? `Partial lock. ${weak.join(". ")}. Monitoring elevated.`
      : "Partial signal lock. Monitoring elevated.";
  }
  if (breakdown.total >= 40)
    return "Weak signal integrity. Manual verification recommended.";
  return "CRITICAL: Identity cannot be confirmed. Check-in blocked.";
}

// ══════════════════════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════════════════════

export default function TrustScoreDisplay({
  breakdown,
  sessionStatus,
  trustLevel,
  explanation,
  compact = false,
}: Props) {
  const level        = getTrustLevel(breakdown.total);
  const levelName    = trustLevel ? trustLevel.replace(/_/g, " ").toLowerCase()
                                              .replace(/\b\w/g, c => c.toUpperCase())
                                  : statusLabel(breakdown, sessionStatus);
  const explainText  = explanation ?? defaultExplanation(breakdown, sessionStatus);
  const showAlert    = breakdown.total > 0;

  if (compact) {
    // Compact: just the circular meter + label — used inline
    return (
      <div className="flex flex-col items-center gap-3">
        <NeuralTrustMeter score={breakdown.total} size={120} />
        <span
          className="text-xs font-mono font-bold tracking-widest uppercase px-3 py-1 rounded-full"
          style={{
            background: `${level.color}14`,
            border:     `1px solid ${level.color}44`,
            color:      level.color,
            textShadow: `0 0 6px ${level.color}`,
          }}
        >
          {levelName}
        </span>
      </div>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {/* ── Meter + level badge ── */}
        <div className="flex flex-col items-center py-2 gap-3">
          <NeuralTrustMeter
            score={breakdown.total}
            scanning={sessionStatus === "temporary"}
            size={200}
          />

          {/* Confirmed ring glow on final */}
          {sessionStatus === "final" && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl px-5 py-2 text-center"
              style={{
                background: "rgba(0,255,136,0.07)",
                border:     "1px solid rgba(0,255,136,0.3)",
                boxShadow:  "0 0 18px rgba(0,255,136,0.1)",
              }}
            >
              <span
                className="text-xs font-mono font-black tracking-widest uppercase"
                style={{ color: "#00ff88", textShadow: "0 0 8px #00ff88" }}
              >
                ✓ Attendance Confirmed
              </span>
            </motion.div>
          )}

          {sessionStatus !== "final" && (
            <motion.div
              key={levelName}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-widest uppercase"
              style={{
                background: `${level.color}14`,
                border:     `1px solid ${level.color}44`,
                color:      level.color,
                textShadow: `0 0 8px ${level.color}`,
                boxShadow:  `0 0 12px ${level.color}22`,
              }}
            >
              {levelName}
            </motion.div>
          )}
        </div>

        {/* ── Signal breakdown bars ── */}
        <TrustBreakdownPanel breakdown={breakdown} />

        {/* ── Neural Core alert card ── */}
        {showAlert && (
          <NeuralCoreAlert
            score={breakdown.total}
            levelName={levelName}
            explanation={explainText}
            visible
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}