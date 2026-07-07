// src/components/GlitchEffect.tsx
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  active: boolean;       // show only when trust < 40
  intensity?: "low" | "medium" | "high";
}

export default function GlitchEffect({ active, intensity = "medium" }: Props) {
  const [frame, setFrame] = useState(0);

  // Drive random glitch frames
  useEffect(() => {
    if (!active) return;
    const speeds = { low: 400, medium: 200, high: 80 };
    const id = setInterval(() => setFrame((f) => f + 1), speeds[intensity]);
    return () => clearInterval(id);
  }, [active, intensity]);

  if (!active) return null;

  const offsetX = (Math.random() - 0.5) * 8;
  const offsetY = (Math.random() - 0.5) * 3;
  const showSlice = frame % 4 === 0;

  return (
    <AnimatePresence>
      <motion.div
        className="pointer-events-none absolute inset-0 z-50 overflow-hidden rounded-inherit"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Scan line sweep */}
        <motion.div
          className="absolute left-0 right-0 h-px bg-red-500"
          style={{ opacity: 0.6 }}
          animate={{ top: ["0%", "100%"] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
        />

        {/* Chromatic aberration — red ghost */}
        <motion.div
          className="absolute inset-0"
          style={{
            background: "rgba(255,0,0,0.04)",
            transform: `translate(${offsetX}px, ${offsetY}px)`,
            mixBlendMode: "screen",
          }}
          animate={{ opacity: [0.04, 0.08, 0.04] }}
          transition={{ duration: 0.1, repeat: Infinity }}
        />

        {/* Chromatic aberration — cyan ghost */}
        <motion.div
          className="absolute inset-0"
          style={{
            background: "rgba(0,255,255,0.03)",
            transform: `translate(${-offsetX}px, ${-offsetY}px)`,
            mixBlendMode: "screen",
          }}
          animate={{ opacity: [0.03, 0.07, 0.03] }}
          transition={{ duration: 0.15, repeat: Infinity }}
        />

        {/* Random horizontal slices */}
        {showSlice && (
          <motion.div
            className="absolute left-0 right-0 bg-red-900"
            style={{
              top:     `${Math.random() * 90}%`,
              height:  `${Math.random() * 4 + 1}px`,
              opacity: 0.3,
              transform: `translateX(${(Math.random() - 0.5) * 20}px)`,
            }}
            initial={{ opacity: 0.3 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
          />
        )}

        {/* Warning text overlay */}
        <motion.div
          className="absolute inset-0 flex items-center justify-center"
          animate={{ opacity: [0, 0.15, 0] }}
          transition={{ duration: 0.3, repeat: Infinity, repeatDelay: 1.2 }}
        >
          <span
            className="font-mono font-black text-red-500 tracking-widest select-none"
            style={{ fontSize: "clamp(8px, 2vw, 14px)", textShadow: "0 0 10px #ff0000" }}
          >
            ▒▒ ANOMALY DETECTED ▒▒
          </span>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}