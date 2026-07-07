// src/components/ValidationStatusPanel.tsx
import { motion, AnimatePresence } from "framer-motion";
import { MapPin, Wifi, Network, Radio, Eye, Brain, ShieldCheck } from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

export interface ValidationCheck {
  /** Short display key that maps to a cyberpunk identity */
  label:    "GPS" | "Anti-Spoof" | "WiFi" | "Mesh" | "Peers" | "RSSI" | "Face ID";
  passed:   boolean;
  scanning?: boolean;   // pulsing animation — currently being evaluated
  score?:   number;     // optional raw score for this signal
  max?:     number;     // optional max for this signal
}

interface Props {
  checks:   ValidationCheck[];
  visible:  boolean;
  compact?: boolean;    // minimal chip-only mode (used inline in dashboard)
}

// ── Static metadata per check label ───────────────────────────────────────

const META: Record<ValidationCheck["label"], {
  cyber: string;
  sub:   string;
  icon:  React.ReactNode;
  color: string;
}> = {
  "GPS":        { cyber: "Spatial Anchor",   sub: "Geofence",       icon: <MapPin      size={12} />, color: "#00ff88" },
  "Anti-Spoof": { cyber: "Pattern Shadow",   sub: "Behavioral",     icon: <Brain       size={12} />, color: "#cc44ff" },
  "WiFi":       { cyber: "Network Link",     sub: "College WiFi",   icon: <Wifi        size={12} />, color: "#00e5ff" },
  "Mesh":       { cyber: "Mesh Pulse",       sub: "BT Peers",       icon: <Radio       size={12} />, color: "#ff88aa" },
  "Peers":      { cyber: "Signal Ghosts",    sub: "WiFi Peers",     icon: <Network     size={12} />, color: "#aa88ff" },
  "RSSI":       { cyber: "Signal Purity",    sub: "RSSI dBm",       icon: <Wifi        size={12} />, color: "#ffcc00" },
  "Face ID":    { cyber: "Biometric Ghost",  sub: "Face Liveness",  icon: <Eye         size={12} />, color: "#ff6600" },
};

// ── Chip (compact mode) ───────────────────────────────────────────────────

function ValidationChip({ check }: { check: ValidationCheck }) {
  const meta  = META[check.label];
  const color = check.scanning
    ? "#00e5ff"
    : check.passed
      ? meta.color
      : "#ff4444";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono font-bold select-none"
      style={{
        background:  check.scanning
          ? "rgba(0,229,255,0.08)"
          : check.passed
            ? `${color}12`
            : "rgba(255,68,68,0.08)",
        border:      `1px solid ${color}44`,
        color,
        textShadow:  check.passed || check.scanning ? `0 0 6px ${color}` : "none",
        boxShadow:   check.scanning ? `0 0 8px ${color}33` : "none",
      }}
    >
      {/* Status marker */}
      {check.scanning ? (
        <motion.span
          animate={{ opacity: [1, 0.3, 1] }}
          transition={{ duration: 0.7, repeat: Infinity }}
        >
          ▸
        </motion.span>
      ) : (
        <span>{check.passed ? "✓" : "✗"}</span>
      )}

      {/* Icon */}
      <span style={{ opacity: 0.8 }}>{meta.icon}</span>

      {/* Label */}
      <span>{check.label}</span>
    </motion.div>
  );
}

// ── Full row (detailed mode) ───────────────────────────────────────────────

function ValidationRow({ check, idx }: { check: ValidationCheck; idx: number }) {
  const meta  = META[check.label];
  const color = check.scanning
    ? "#00e5ff"
    : check.passed
      ? meta.color
      : "#ff4444";

  const pct = check.score != null && check.max
    ? Math.min(100, (check.score / check.max) * 100)
    : check.passed ? 100 : 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: idx * 0.05 }}
      className="relative flex items-center gap-3 px-4 py-2.5"
      style={{
        background: check.scanning ? `${color}07` : "transparent",
        borderBottom: "1px solid rgba(255,255,255,0.04)",
      }}
    >
      {/* Active left border */}
      {check.scanning && (
        <motion.div
          className="absolute left-0 top-0 bottom-0 w-0.5"
          style={{ background: color, boxShadow: `0 0 6px ${color}` }}
          layoutId="activeValidationBar"
        />
      )}

      {/* Row number */}
      <span
        className="text-xs font-mono w-4 text-right flex-shrink-0"
        style={{ color: "rgba(255,255,255,0.12)" }}
      >
        {String(idx + 1).padStart(2, "0")}
      </span>

      {/* Signal icon */}
      <span
        className="flex-shrink-0"
        style={{
          color:  check.scanning || check.passed ? color : "rgba(255,255,255,0.2)",
          filter: check.scanning ? `drop-shadow(0 0 4px ${color})` : "none",
        }}
      >
        {meta.icon}
      </span>

      {/* Labels */}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span
            className="text-xs font-mono font-bold"
            style={{
              color: check.scanning
                ? color
                : check.passed
                  ? color
                  : "#ff4444",
            }}
          >
            {meta.cyber}
          </span>
          <span
            className="text-xs font-mono"
            style={{ color: "rgba(150,150,180,0.35)" }}
          >
            /{meta.sub}
          </span>
        </div>

        {/* Score bar (shown only when score is available) */}
        {check.score != null && check.max != null && (
          <div
            className="h-0.5 mt-1 rounded-full overflow-hidden"
            style={{ background: "rgba(255,255,255,0.06)" }}
          >
            <motion.div
              className="h-full rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              style={{
                background: `linear-gradient(90deg, ${color}44, ${color})`,
                boxShadow:  `0 0 4px ${color}66`,
              }}
            />
          </div>
        )}
      </div>

      {/* Score label */}
      {check.score != null && check.max != null && (
        <span
          className="text-xs font-mono flex-shrink-0"
          style={{ color: check.passed ? `${color}99` : "rgba(255,68,68,0.6)" }}
        >
          {check.score}/{check.max}
        </span>
      )}

      {/* Status icon */}
      <span className="flex-shrink-0 w-5 text-center">
        {check.scanning ? (
          <motion.span
            className="text-xs font-mono"
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 0.7, repeat: Infinity }}
            style={{ color }}
          >
            ▸
          </motion.span>
        ) : (
          <span
            className="text-xs font-mono font-bold"
            style={{
              color,
              textShadow: check.passed ? `0 0 6px ${color}` : "none",
            }}
          >
            {check.passed ? "✓" : "✗"}
          </span>
        )}
      </span>
    </motion.div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Main Component
// ══════════════════════════════════════════════════════════════════════════

export default function ValidationStatusPanel({ checks, visible, compact = false }: Props) {
  const passed  = checks.filter((c) => c.passed).length;
  const total   = checks.length;
  const allPass = passed === total && total > 0;
  const anyFail = checks.some((c) => !c.passed && !c.scanning);

  const headerColor = allPass ? "#00ff88" : anyFail ? "#ff4444" : "#00e5ff";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25 }}
        >
          {/* ── COMPACT MODE — chip grid ── */}
          {compact ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-mono"
                  style={{ color: "rgba(150,150,180,0.5)" }}
                >
                  Checks:
                </span>
                <span
                  className="text-xs font-mono font-bold"
                  style={{
                    color: allPass ? "#00ff88" : "#00e5ff",
                    textShadow: allPass ? "0 0 6px #00ff88" : "none",
                  }}
                >
                  {passed}/{total} passed
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {checks.map((c) => (
                  <ValidationChip key={c.label} check={c} />
                ))}
              </div>
            </div>
          ) : (
            /* ── FULL MODE — detailed rows ── */
            <div
              className="rounded-xl overflow-hidden"
              style={{
                background:  "rgba(3, 3, 18, 0.97)",
                border:      `1px solid ${headerColor}22`,
                boxShadow:   `inset 0 0 30px rgba(0,0,0,0.5), 0 0 16px ${headerColor}08`,
              }}
            >
              {/* Header */}
              <div
                className="flex items-center justify-between px-4 py-2.5 border-b"
                style={{ borderColor: "rgba(255,255,255,0.06)" }}
              >
                <div className="flex items-center gap-2">
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full"
                    animate={allPass
                      ? { backgroundColor: "#00ff88", boxShadow: "0 0 6px #00ff88" }
                      : {
                          backgroundColor: ["#00e5ff", "#00e5ffaa", "#00e5ff"],
                          boxShadow:       ["0 0 4px #00e5ff", "0 0 1px #00e5ff", "0 0 4px #00e5ff"],
                        }
                    }
                    transition={{ duration: 1, repeat: allPass ? 0 : Infinity }}
                  />
                  <span
                    className="text-xs font-mono font-bold tracking-widest uppercase"
                    style={{ color: headerColor, textShadow: `0 0 6px ${headerColor}` }}
                  >
                    {allPass ? "▸ All Systems Nominal" : "▸ Validation Matrix"}
                  </span>
                </div>

                {/* Pass counter */}
                <div className="flex items-center gap-1.5">
                  {allPass && (
                    <ShieldCheck
                      size={12}
                      style={{ color: "#00ff88", filter: "drop-shadow(0 0 4px #00ff88)" }}
                    />
                  )}
                  <span
                    className="text-xs font-mono font-bold"
                    style={{
                      color: allPass ? "#00ff88" : headerColor,
                      textShadow: allPass ? "0 0 6px #00ff88" : "none",
                    }}
                  >
                    {passed}/{total}
                  </span>
                </div>
              </div>

              {/* Signal rows */}
              <div>
                {checks.map((check, idx) => (
                  <ValidationRow key={check.label} check={check} idx={idx} />
                ))}
              </div>

              {/* Footer progress bar */}
              <div
                className="px-4 py-2 border-t"
                style={{ borderColor: "rgba(255,255,255,0.06)" }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex-1 h-1 rounded-full overflow-hidden"
                    style={{ background: "rgba(255,255,255,0.06)" }}
                  >
                    <motion.div
                      className="h-full rounded-full"
                      animate={{ width: `${(passed / Math.max(total, 1)) * 100}%` }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                      style={{
                        background: allPass
                          ? "linear-gradient(90deg,#00ff8866,#00ff88)"
                          : anyFail
                            ? "linear-gradient(90deg,#ff444466,#ff4444)"
                            : "linear-gradient(90deg,#00e5ff44,#00e5ff)",
                        boxShadow: allPass
                          ? "0 0 6px #00ff8888"
                          : anyFail
                            ? "0 0 6px #ff444488"
                            : "0 0 4px #00e5ff88",
                      }}
                    />
                  </div>
                  <span
                    className="text-xs font-mono flex-shrink-0"
                    style={{
                      color: allPass ? "#00ff88" : anyFail ? "#ff4444" : "rgba(0,229,255,0.4)",
                    }}
                  >
                    {allPass
                      ? "CLEARED"
                      : anyFail
                        ? `${total - passed} FAILED`
                        : "SCANNING…"}
                  </span>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}