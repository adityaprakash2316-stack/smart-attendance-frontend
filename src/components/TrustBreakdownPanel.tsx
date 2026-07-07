// src/components/TrustBreakdownPanel.tsx
import { motion } from "framer-motion";
import { MapPin, Wifi, Network, Radio, Eye, Brain } from "lucide-react";

interface Breakdown {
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
  breakdown: Breakdown;
  compact?:  boolean;
}

const SIGNALS = [
  {
    key:   "gps"       as const,
    label: "Spatial Anchor",
    sub:   "Geofence",
    max:   27,
    icon:  <MapPin  size={14} />,
    color: "#00ff88",
  },
  {
    key:   "wifi"      as const,
    label: "Network Link",
    sub:   "College WiFi",
    max:   20,
    icon:  <Wifi    size={14} />,
    color: "#00e5ff",
  },
  {
    key:   "wifiPeers" as const,
    label: "Signal Ghosts",
    sub:   "WiFi Peers",
    max:   15,
    icon:  <Network size={14} />,
    color: "#aa88ff",
  },
  {
    key:   "mesh"      as const,
    label: "Mesh Pulse",
    sub:   "BT Mesh Peers",
    max:   15,
    icon:  <Radio   size={14} />,
    color: "#ff88aa",
  },
  {
    key:   "rssi"      as const,
    label: "Signal Purity",
    sub:   "RSSI Strength",
    max:   10,
    icon:  <Wifi    size={14} />,
    color: "#ffcc00",
  },
  {
    key:   "face"      as const,
    label: "Biometric Ghost",
    sub:   "Face Liveness",
    max:   8,
    icon:  <Eye     size={14} />,
    color: "#ff6600",
  },
  {
    key:   "pattern"   as const,
    label: "Pattern Shadow",
    sub:   "Behavioral",
    max:   5,
    icon:  <Brain   size={14} />,
    color: "#cc44ff",
  },
];

function scoreColor(score: number, max: number): string {
  const pct = score / max;
  if (pct >= 0.9) return "#00ff88";
  if (pct >= 0.6) return "#ffcc00";
  if (pct > 0)    return "#ff6600";
  return "#ff2222";
}

export default function TrustBreakdownPanel({ breakdown, compact = false }: Props) {
  const signals = SIGNALS.map((s) => ({
    ...s,
    score: (breakdown as any)[s.key] ?? 0,
  }));

  return (
    <div
      className="rounded-xl border p-4 space-y-3"
      style={{
        background:   "rgba(5, 5, 20, 0.95)",
        borderColor:  "rgba(0,229,255,0.2)",
        boxShadow:    "inset 0 0 30px rgba(0,229,255,0.03)",
      }}
    >
      {/* Header */}
      {!compact && (
        <div className="flex items-center justify-between mb-1">
          <span
            className="text-xs font-mono font-bold tracking-widest uppercase"
            style={{ color: "#00e5ff", textShadow: "0 0 8px #00e5ff" }}
          >
            ▸ Signal Matrix
          </span>
          <span
            className="text-xs font-mono"
            style={{ color: "rgba(0,229,255,0.5)" }}
          >
            {breakdown.total}/100
          </span>
        </div>
      )}

      {signals.map((sig, idx) => {
        const pct  = sig.max > 0 ? Math.min((sig.score / sig.max) * 100, 100) : 0;
        const col  = scoreColor(sig.score, sig.max);
        const dead = sig.score === 0;

        return (
          <div key={sig.key}>
            <div className="flex items-center justify-between mb-1">
              <span
                className="flex items-center gap-1.5 text-xs font-mono"
                style={{ color: dead ? "rgba(255,255,255,0.3)" : "#c0c0e0" }}
              >
                <span style={{ color: dead ? "rgba(255,255,255,0.2)" : sig.color }}>
                  {sig.icon}
                </span>
                {compact ? sig.sub : sig.label}
              </span>
              {/* Always show score/max — never show "—" even when zero */}
              <span
                className="text-xs font-mono font-bold"
                style={{
                  color:      col,
                  textShadow: dead ? "none" : `0 0 6px ${col}`,
                }}
              >
                {sig.score}/{sig.max}
              </span>
            </div>

            {/* Bar track */}
            <div
              className="h-1.5 rounded-full overflow-hidden"
              style={{ background: "rgba(255,255,255,0.06)" }}
            >
              <motion.div
                className="h-full rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.8, delay: idx * 0.06, ease: "easeOut" }}
                style={{
                  background: dead
                    ? "rgba(255,255,255,0.05)"
                    : `linear-gradient(90deg, ${col}88, ${col})`,
                  boxShadow: dead ? "none" : `0 0 6px ${col}88`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}