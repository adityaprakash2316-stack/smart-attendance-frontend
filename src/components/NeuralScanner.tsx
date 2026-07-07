// src/components/NeuralScanner.tsx
import { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapPin, Wifi, Network, Radio, Eye, Brain, Activity } from "lucide-react";

// ── Signal definitions ─────────────────────────────────────────────────────

export interface SignalResult {
  gps:       { passed: boolean; accuracy?: number; lat?: number; lng?: number };
  wifi:      { passed: boolean; name?: string; bssid?: string };
  wifiPeers: { passed: boolean; count: number };
  mesh:      { passed: boolean; count: number };
  rssi:      { passed: boolean; value?: number };
  face:      { passed: boolean; challenge?: string };
  pattern:   { passed: boolean; suspicionLevel?: number };
}

export type SignalKey = keyof SignalResult;

interface SignalConfig {
  key:       SignalKey;
  label:     string;
  sub:       string;
  icon:      React.ReactNode;
  color:     string;
  scanMs:    number;   // how long the scan animation runs
}

const SIGNALS: SignalConfig[] = [
  { key: "gps",       label: "Spatial Anchor",   sub: "GPS / Geofence",      icon: <MapPin   size={14} />, color: "#00ff88", scanMs: 1200 },
  { key: "wifi",      label: "Network Link",      sub: "College WiFi",         icon: <Wifi     size={14} />, color: "#00e5ff", scanMs: 900  },
  { key: "wifiPeers", label: "Signal Ghosts",     sub: "WiFi Peer Count",      icon: <Network  size={14} />, color: "#aa88ff", scanMs: 1500 },
  { key: "mesh",      label: "Mesh Pulse",        sub: "Bluetooth Peers",      icon: <Radio    size={14} />, color: "#ff88aa", scanMs: 1800 },
  { key: "rssi",      label: "Signal Purity",     sub: "RSSI Strength",        icon: <Activity size={14} />, color: "#ffcc00", scanMs: 700  },
  { key: "face",      label: "Biometric Ghost",   sub: "Face Liveness",        icon: <Eye      size={14} />, color: "#ff6600", scanMs: 2500 },
  { key: "pattern",   label: "Pattern Shadow",    sub: "Behavioral History",   icon: <Brain    size={14} />, color: "#cc44ff", scanMs: 600  },
];

// ── Per-signal state ───────────────────────────────────────────────────────

type SignalStatus = "pending" | "scanning" | "pass" | "fail" | "skip";

interface SignalState {
  status:  SignalStatus;
  value:   string;
}

function statusIcon(status: SignalStatus, color: string) {
  switch (status) {
    case "pass":    return <span style={{ color, textShadow: `0 0 6px ${color}` }}>✓</span>;
    case "fail":    return <span style={{ color: "#ff4444", textShadow: "0 0 6px #ff4444" }}>✗</span>;
    case "skip":    return <span style={{ color: "rgba(255,255,255,0.2)" }}>—</span>;
    case "scanning":return (
      <motion.span
        animate={{ opacity: [1, 0.3, 1] }}
        transition={{ duration: 0.6, repeat: Infinity }}
        style={{ color }}
      >▸</motion.span>
    );
    default:        return <span style={{ color: "rgba(255,255,255,0.15)" }}>·</span>;
  }
}

function buildValue(key: SignalKey, result: Partial<SignalResult>): string {
  const r = result as any;
  switch (key) {
    case "gps":
      if (!r?.gps) return "—";
      if (r.gps.lat) return `${r.gps.lat.toFixed(4)}, ${r.gps.lng?.toFixed(4)}`;
      return r.gps.passed ? "Locked" : "Out of range";
    case "wifi":
      if (!r?.wifi) return "—";
      return r.wifi.name ? r.wifi.name : r.wifi.passed ? "Connected" : "Not on WiFi";
    case "wifiPeers":
      if (!r?.wifiPeers) return "—";
      return `${r.wifiPeers.count} peer${r.wifiPeers.count !== 1 ? "s" : ""}`;
    case "mesh":
      if (!r?.mesh) return "—";
      return `${r.mesh.count} node${r.mesh.count !== 1 ? "s" : ""}`;
    case "rssi":
      if (!r?.rssi) return "—";
      return r.rssi.value ? `${r.rssi.value} dBm` : r.rssi.passed ? "Strong" : "Weak";
    case "face":
      if (!r?.face) return "—";
      return r.face.challenge
        ? `${r.face.challenge} challenge`
        : r.face.passed ? "Verified" : "Failed";
    case "pattern":
      if (!r?.pattern) return "—";
      return r.pattern.suspicionLevel !== undefined
        ? `Suspicion: ${r.pattern.suspicionLevel}`
        : r.pattern.passed ? "Clean" : "Anomalous";
    default: return "—";
  }
}

// ══════════════════════════════════════════════════════════════════════════
// Props
// ══════════════════════════════════════════════════════════════════════════

interface Props {
  /** Which signal is currently being scanned. null = not yet started. */
  activeSignal:   SignalKey | null;
  /** Completed signal results */
  results:        Partial<SignalResult>;
  /** Show the scanner (false = don't render) */
  visible:        boolean;
  /** Overall scanning complete */
  complete?:      boolean;
  /** Total Neural Trust score (shown when complete) */
  totalScore?:    number;
}

// ══════════════════════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════════════════════

export default function NeuralScanner({
  activeSignal, results, visible, complete = false, totalScore,
}: Props) {
  const [states, setStates] = useState<Record<SignalKey, SignalState>>(() => {
    const init = {} as Record<SignalKey, SignalState>;
    SIGNALS.forEach((s) => { init[s.key] = { status: "pending", value: "—" }; });
    return init;
  });

  // Sync incoming results & activeSignal → per-row state
  useEffect(() => {
    setStates((prev) => {
      const next = { ...prev };
      SIGNALS.forEach(({ key }) => {
        const res = (results as any)[key];
        if (key === activeSignal) {
          next[key] = { status: "scanning", value: "Scanning…" };
        } else if (res !== undefined) {
          next[key] = {
            status: res.passed ? "pass" : "fail",
            value:  buildValue(key, results),
          };
        }
        // else stays "pending"
      });
      return next;
    });
  }, [activeSignal, results]);

  const activeIdx = activeSignal ? SIGNALS.findIndex((s) => s.key === activeSignal) : -1;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="rounded-xl overflow-hidden"
          style={{
            background:   "rgba(3, 3, 18, 0.98)",
            border:       "1px solid rgba(0,229,255,0.18)",
            boxShadow:    "inset 0 0 40px rgba(0,0,0,0.6), 0 0 20px rgba(0,229,255,0.05)",
          }}
        >
          {/* ── Header bar ── */}
          <div
            className="flex items-center justify-between px-4 py-2.5 border-b"
            style={{ borderColor: "rgba(0,229,255,0.12)" }}
          >
            <div className="flex items-center gap-2">
              {/* Status dot */}
              <motion.span
                className="w-2 h-2 rounded-full"
                animate={complete
                  ? { backgroundColor: "#00ff88", boxShadow: "0 0 6px #00ff88" }
                  : {
                      backgroundColor: ["#00e5ff", "#00e5ff44", "#00e5ff"],
                      boxShadow: ["0 0 4px #00e5ff", "0 0 1px #00e5ff", "0 0 4px #00e5ff"],
                    }}
                transition={{ duration: 1, repeat: complete ? 0 : Infinity }}
              />
              <span
                className="text-xs font-mono font-bold tracking-widest uppercase"
                style={{ color: "#00e5ff", textShadow: "0 0 6px #00e5ff" }}
              >
                Neural Scanner
              </span>
            </div>
            <span
              className="text-xs font-mono"
              style={{ color: "rgba(0,229,255,0.4)" }}
            >
              {complete
                ? `Score: ${totalScore ?? "—"}/100`
                : activeSignal
                  ? `Probing ${SIGNALS.find(s => s.key === activeSignal)?.label ?? ""}…`
                  : "Awaiting signals…"}
            </span>
          </div>

          {/* ── Signal rows ── */}
          <div className="divide-y" style={{ borderColor: "rgba(255, 255, 255, 0.04)" }}>
            {SIGNALS.map((sig, idx) => {
              const state   = states[sig.key];
              const isActive = sig.key === activeSignal;
              const isDone  = state.status === "pass" || state.status === "fail";

              return (
                <motion.div
                  key={sig.key}
                  className="relative flex items-center gap-3 px-4 py-2.5"
                  animate={{
                    backgroundColor: isActive
                      ? `${sig.color}0a`
                      : "transparent",
                  }}
                  transition={{ duration: 0.3 }}
                >
                  {/* Active row left border */}
                  {isActive && (
                    <motion.div
                      className="absolute left-0 top-0 bottom-0 w-0.5"
                      style={{ background: sig.color, boxShadow: `0 0 6px ${sig.color}` }}
                      layoutId="activeBar"
                    />
                  )}

                  {/* Scan sweep on active row */}
                  {isActive && (
                    <motion.div
                      className="absolute left-0 right-0 h-px pointer-events-none"
                      style={{ background: `${sig.color}33`, top: "50%" }}
                      animate={{ scaleX: [0, 1, 0], originX: 0 }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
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
                    className="flex-shrink-0 transition-all duration-300"
                    style={{
                      color: isActive || isDone ? sig.color : "rgba(255,255,255,0.2)",
                      filter: isActive ? `drop-shadow(0 0 4px ${sig.color})` : "none",
                    }}
                  >
                    {sig.icon}
                  </span>

                  {/* Labels */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className="text-xs font-mono font-bold"
                        style={{
                          color: isActive
                            ? sig.color
                            : isDone
                              ? state.status === "pass" ? sig.color : "#ff4444"
                              : "rgba(200,200,230,0.4)",
                        }}
                      >
                        {sig.label}
                      </span>
                      <span
                        className="text-xs font-mono hidden sm:inline"
                        style={{ color: "rgba(150,150,180,0.35)" }}
                      >
                        /{sig.sub}
                      </span>
                    </div>
                  </div>

                  {/* Value */}
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={state.value}
                      initial={{ opacity: 0, x: 4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      className="text-xs font-mono truncate max-w-[100px] text-right"
                      style={{
                        color: isActive
                          ? `${sig.color}99`
                          : state.status === "fail"
                            ? "rgba(255,68,68,0.7)"
                            : state.status === "pass"
                              ? `${sig.color}bb`
                              : "rgba(255,255,255,0.15)",
                      }}
                    >
                      {state.value}
                    </motion.span>
                  </AnimatePresence>

                  {/* Status icon */}
                  <span className="flex-shrink-0 w-4 text-center text-xs font-bold">
                    {statusIcon(state.status, sig.color)}
                  </span>
                </motion.div>
              );
            })}
          </div>

          {/* ── Footer progress bar ── */}
          <div
            className="px-4 py-2 border-t"
            style={{ borderColor: "rgba(0,229,255,0.12)" }}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex-1 h-1 rounded-full overflow-hidden"
                style={{ background: "rgba(255,255,255,0.06)" }}
              >
                <motion.div
                  className="h-full rounded-full"
                  animate={{
                    width: complete
                      ? "100%"
                      : `${activeIdx >= 0 ? ((activeIdx + 0.5) / SIGNALS.length) * 100 : 0}%`,
                  }}
                  transition={{ duration: 0.5 }}
                  style={{
                    background: complete
                      ? "linear-gradient(90deg, #00ff8866, #00ff88)"
                      : "linear-gradient(90deg, #00e5ff44, #00e5ff)",
                    boxShadow: complete ? "0 0 6px #00ff8888" : "0 0 4px #00e5ff88",
                  }}
                />
              </div>
              <span
                className="text-xs font-mono flex-shrink-0"
                style={{ color: "rgba(0,229,255,0.4)" }}
              >
                {complete
                  ? "7/7"
                  : activeIdx >= 0
                    ? `${activeIdx + 1}/7`
                    : "0/7"}
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}