// src/components/NeuralCoreAlert.tsx
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, ShieldAlert, ShieldCheck, Shield, Zap } from "lucide-react";
import { getTrustLevel } from "./NeuralTrustMeter";

interface Props {
  score:       number;
  explanation: string;
  levelName:   string;
  visible:     boolean;
  onDismiss?:  () => void;
}

function LevelIcon({ score }: { score: number }) {
  if (score >= 95) return <ShieldCheck size={22} />;
  if (score >= 80) return <Shield      size={22} />;
  if (score >= 60) return <Zap         size={22} />;
  return <ShieldAlert size={22} />;
}

export default function NeuralCoreAlert({
  score, explanation, levelName, visible, onDismiss,
}: Props) {
  const level = getTrustLevel(score);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0,  scale: 1    }}
          exit={{ opacity: 0, y: -12, scale: 0.96   }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="relative rounded-xl overflow-hidden p-4"
          style={{
            background:  "rgba(5,5,20,0.97)",
            border:      `1px solid ${level.color}44`,
            boxShadow:   `0 0 20px ${level.color}22, 0 0 40px ${level.color}11`,
          }}
        >
          {/* Top glow bar */}
          <div
            className="absolute top-0 left-0 right-0 h-0.5"
            style={{
              background: `linear-gradient(90deg, transparent, ${level.color}, transparent)`,
              boxShadow:  `0 0 8px ${level.color}`,
            }}
          />

          {/* Corner brackets */}
          {["top-2 left-2", "top-2 right-2", "bottom-2 left-2", "bottom-2 right-2"].map((pos, i) => (
            <div
              key={i}
              className={`absolute w-3 h-3 ${pos}`}
              style={{
                borderTop:    i < 2 ? `1px solid ${level.color}88` : "none",
                borderBottom: i >= 2 ? `1px solid ${level.color}88` : "none",
                borderLeft:   i % 2 === 0 ? `1px solid ${level.color}88` : "none",
                borderRight:  i % 2 !== 0 ? `1px solid ${level.color}88` : "none",
              }}
            />
          ))}

          <div className="flex items-start gap-3">
            {/* Icon */}
            <motion.div
              animate={score < 40
                ? { opacity: [1, 0.4, 1], scale: [1, 1.1, 1] }
                : { opacity: 1 }}
              transition={{ duration: 0.8, repeat: score < 40 ? Infinity : 0 }}
              style={{ color: level.color, filter: `drop-shadow(0 0 6px ${level.color})` }}
            >
              <LevelIcon score={score} />
            </motion.div>

            <div className="flex-1 min-w-0">
              {/* Level name */}
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className="text-xs font-mono font-bold tracking-widest uppercase"
                  style={{ color: level.color, textShadow: `0 0 6px ${level.color}` }}
                >
                  {levelName}
                </span>
                <span
                  className="text-lg font-black font-mono"
                  style={{ color: level.color, textShadow: `0 0 8px ${level.color}` }}
                >
                  {score}
                </span>
              </div>

              {/* Explanation */}
              <p
                className="text-xs font-mono leading-relaxed"
                style={{ color: "rgba(200,200,230,0.75)" }}
              >
                {explanation}
              </p>
            </div>
          </div>

          {/* Dismiss */}
          {onDismiss && (
            <button
              onClick={onDismiss}
              className="absolute top-2.5 right-2.5 text-xs font-mono opacity-40 hover:opacity-80 transition-opacity"
              style={{ color: level.color }}
            >
              ✕
            </button>
          )}

          {/* Animated scan line */}
          <motion.div
            className="absolute left-0 right-0 h-px pointer-events-none"
            style={{ background: `${level.color}44` }}
            animate={{ top: ["0%", "100%"] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "linear" }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}