// src/components/NeuralTrustMeter.tsx
import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ── Trust level config ─────────────────────────────────────────────────────
export const TRUST_LEVELS = {
  PURE_SIGNAL:        { name: "Pure Signal",        color: "#00ff88", glow: "#00ff88", min: 95, pulse: 2 },
  STABLE_LINK:        { name: "Stable Link",         color: "#00e5ff", glow: "#00e5ff", min: 80, pulse: 3 },
  FLUCTUATING_ENTITY: { name: "Fluctuating Entity",  color: "#ffaa00", glow: "#ff8800", min: 60, pulse: 1 },
  GHOST_WARNING:      { name: "Ghost Warning",        color: "#ff4444", glow: "#ff0000", min: 40, pulse: 0.8 },
  ANOMALY_DETECTED:   { name: "Anomaly Detected",     color: "#cc0000", glow: "#ff0000", min: 0,  pulse: 0.5 },
};

export function getTrustLevel(score: number) {
  if (score >= 95) return TRUST_LEVELS.PURE_SIGNAL;
  if (score >= 80) return TRUST_LEVELS.STABLE_LINK;
  if (score >= 60) return TRUST_LEVELS.FLUCTUATING_ENTITY;
  if (score >= 40) return TRUST_LEVELS.GHOST_WARNING;
  return TRUST_LEVELS.ANOMALY_DETECTED;
}

interface Props {
  score:     number;
  scanning?: boolean;   // show rotating scan line
  size?:     number;    // px (default 220)
  animated?: boolean;
}

export default function NeuralTrustMeter({ score, scanning = false, size = 220, animated = true }: Props) {
  const level        = getTrustLevel(score);
  const radius       = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset   = circumference - (Math.min(score, 100) / 100) * circumference;

  // ── Outer tick marks ─────────────────────────────────────────────────────
  const ticks = Array.from({ length: 40 }, (_, i) => {
    const angle = (i / 40) * 360;
    const rad   = (angle * Math.PI) / 180;
    const isMajor = i % 5 === 0;
    const r1 = isMajor ? 46 : 47;
    const r2 = 49;
    return {
      x1: 50 + r1 * Math.cos(rad - Math.PI / 2),
      y1: 50 + r1 * Math.sin(rad - Math.PI / 2),
      x2: 50 + r2 * Math.cos(rad - Math.PI / 2),
      y2: 50 + r2 * Math.sin(rad - Math.PI / 2),
      major: isMajor,
    };
  });

  return (
    <div
      className="relative flex flex-col items-center select-none"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" style={{ overflow: "visible" }}>
        <defs>
          {/* Glow filter */}
          <filter id={`glow-${score}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Scan gradient */}
          <radialGradient id="scanGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor={level.color} stopOpacity="0.15" />
            <stop offset="100%" stopColor={level.color} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Dark background */}
        <circle cx="50" cy="50" r="49" fill="#050510" />

        {/* Scan radial fill */}
        <circle cx="50" cy="50" r="44" fill="url(#scanGrad)" />

        {/* Tick marks */}
        {ticks.map((t, i) => (
          <line
            key={i}
            x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2}
            stroke={level.color}
            strokeWidth={t.major ? 0.8 : 0.4}
            opacity={t.major ? 0.7 : 0.3}
          />
        ))}

        {/* Track ring */}
        <circle
          cx="50" cy="50" r={radius}
          fill="none"
          stroke="#0d0d1f"
          strokeWidth="9"
        />

        {/* Score arc */}
        <motion.circle
          cx="50" cy="50" r={radius}
          fill="none"
          stroke={level.color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: animated ? dashOffset : dashOffset }}
          transition={{ duration: 1.2, ease: "easeOut" }}
          transform="rotate(-90 50 50)"
          style={{
            filter: `drop-shadow(0 0 4px ${level.glow}) drop-shadow(0 0 10px ${level.glow})`,
          }}
        />

        {/* Outer border ring */}
        <circle
          cx="50" cy="50" r="49"
          fill="none"
          stroke={level.color}
          strokeWidth="0.4"
          opacity="0.4"
        />

        {/* Scanning line (rotating) */}
        {scanning && (
          <motion.line
            x1="50" y1="50" x2="50" y2="9"
            stroke={level.color}
            strokeWidth="0.8"
            opacity="0.7"
            style={{ transformOrigin: "50px 50px", filter: `drop-shadow(0 0 3px ${level.glow})` }}
            animate={{ rotate: 360 }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "linear" }}
          />
        )}

        {/* Inner subtle grid circles */}
        {[20, 30].map((r) => (
          <circle key={r} cx="50" cy="50" r={r} fill="none"
            stroke={level.color} strokeWidth="0.2" opacity="0.15" strokeDasharray="2 3" />
        ))}
      </svg>

      {/* Center overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <AnimatePresence mode="wait">
          <motion.div
            key={Math.floor(score / 5)}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.2 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center"
          >
            {/* Score number */}
            <span
              className="font-black font-mono leading-none"
              style={{
                fontSize: size * 0.18,
                color: level.color,
                textShadow: `0 0 12px ${level.glow}, 0 0 24px ${level.glow}`,
              }}
            >
              {score}
            </span>
            <span
              className="font-mono font-semibold tracking-widest uppercase"
              style={{ fontSize: size * 0.055, color: level.color, opacity: 0.7 }}
            >
              TRUST
            </span>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Pulsing outer ring */}
      {animated && (
        <motion.div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{ border: `1px solid ${level.color}` }}
          animate={{ opacity: [0.2, 0.5, 0.2], scale: [1, 1.03, 1] }}
          transition={{ duration: level.pulse, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
    </div>
  );
}