// src/components/NeuralCheckIn.tsx
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, Zap, RefreshCw, Camera, ShieldAlert } from "lucide-react";
import NeuralTrustMeter, { getTrustLevel }  from "./NeuralTrustMeter";
import TrustBreakdownPanel                  from "./TrustBreakdownPanel";
import NeuralCoreAlert                      from "./NeuralCoreAlert";
import GlitchEffect                         from "./GlitchEffect";

// ── Types ──────────────────────────────────────────────────────────────────

type CheckInStage =
  | "idle"
  | "locating"
  | "verifying"
  | "face"
  | "scoring"
  | "submitting"
  | "done"
  | "failed";

type SessionStatus = "idle" | "temporary" | "final";

interface ScoreBreakdown {
  total:     number;
  gps:       number;
  wifi:      number;
  wifiPeers: number;
  mesh:      number;
  rssi:      number;
  face?:     number;
  pattern?:  number;
}

interface ActiveSession {
  subject:   string;
  classroom: string;
}

interface Props {
  // session
  activeSession:   ActiveSession | null;
  sessionStatus:   SessionStatus;

  // check-in state
  checkInStage:    CheckInStage;
  scoreBreakdown:  ScoreBreakdown;
  wasPartiallyFlagged: boolean;

  // heartbeat
  geofenceElapsed:  number;
  geofenceRequired: number;
  entryTime:        string | null;

  // wifi indicator
  isOnWifi:   boolean;
  signalLabel?: string;

  // callbacks
  onCheckIn:       () => void;
  onRegisterFace:  () => void;
  onRetry:         () => void;
}

// ── Stage labels ───────────────────────────────────────────────────────────
const STAGE_LABEL: Record<CheckInStage, string> = {
  idle:       "",
  locating:   "▸ Acquiring Spatial Anchor…",
  verifying:  "▸ Probing Network Matrix…",
  face:       "▸ Biometric Ghost Scan…",
  scoring:    "▸ Neural Core Computing…",
  submitting: "▸ Transmitting Identity Token…",
  done:       "▸ Signal Locked",
  failed:     "▸ Anomaly Detected",
};

function formatTimer(s: number) {
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

// ══════════════════════════════════════════════════════════════════════════
// Component
// ══════════════════════════════════════════════════════════════════════════

export default function NeuralCheckIn({
  activeSession,
  sessionStatus,
  checkInStage,
  scoreBreakdown,
  wasPartiallyFlagged,
  geofenceElapsed,
  geofenceRequired,
  entryTime,
  isOnWifi,
  signalLabel,
  onCheckIn,
  onRegisterFace,
  onRetry,
}: Props) {
  const score = scoreBreakdown.total;
  const level = getTrustLevel(score);
  const isScanning   = ["locating","verifying","scoring","submitting"].includes(checkInStage);
  const showBreakdown = !["idle","locating","face"].includes(checkInStage);
  const showGlitch   = checkInStage === "failed" || (checkInStage === "done" && score < 40);
  const timeLeft     = Math.max(0, geofenceRequired - geofenceElapsed);
  const heartbeatPct = Math.min(100, (geofenceElapsed / geofenceRequired) * 100);

  return (
    <div
      className="relative rounded-2xl overflow-hidden p-5 space-y-4"
      style={{
        background: "linear-gradient(160deg, #030312 0%, #080820 60%, #0a0518 100%)",
        border:     `1px solid ${checkInStage === "idle" ? "rgba(0,229,255,0.15)" : `${level.color}33`}`,
        boxShadow:  checkInStage !== "idle"
          ? `0 0 30px ${level.color}11, inset 0 0 60px rgba(0,0,0,0.5)`
          : "none",
      }}
    >
      {/* Glitch overlay */}
      <GlitchEffect active={showGlitch} intensity="medium" />

      {/* Grid background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-5"
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,229,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,0.3) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />

      {/* Scan line */}
      <motion.div
        className="absolute left-0 right-0 h-px pointer-events-none"
        style={{ background: "rgba(0,229,255,0.08)" }}
        animate={{ top: ["0%", "100%"] }}
        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
      />

      {/* ── Header ── */}
      <div className="relative flex items-center justify-between">
        <div>
          <span
            className="text-xs font-mono font-bold tracking-widest uppercase block"
            style={{ color: "#00e5ff", textShadow: "0 0 8px #00e5ff" }}
          >
            ▸ Neural Check-in
          </span>
          {activeSession && (
            <span className="text-xs font-mono" style={{ color: "rgba(0,229,255,0.5)" }}>
              {activeSession.subject} · {activeSession.classroom}
            </span>
          )}
        </div>

        {/* WiFi badge */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono"
          style={{
            background: isOnWifi ? "rgba(0,229,255,0.1)" : "rgba(255,255,255,0.04)",
            border:     `1px solid ${isOnWifi ? "rgba(0,229,255,0.3)" : "rgba(255,255,255,0.1)"}`,
            color:      isOnWifi ? "#00e5ff" : "rgba(255,255,255,0.3)",
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              background: isOnWifi ? "#00e5ff" : "#444",
              boxShadow:  isOnWifi ? "0 0 4px #00e5ff" : "none",
            }}
          />
          {isOnWifi ? signalLabel || "NETWORK LINK" : "NO SIGNAL"}
        </div>
      </div>

      {/* ── Stage status line ── */}
      <AnimatePresence mode="wait">
        {checkInStage !== "idle" && (
          <motion.div
            key={checkInStage}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="flex items-center gap-2"
          >
            {isScanning && (
              <Loader2
                size={12}
                className="animate-spin flex-shrink-0"
                style={{ color: level.color }}
              />
            )}
            <span
              className="text-xs font-mono"
              style={{
                color:      checkInStage === "failed" ? "#ff4444" : "rgba(200,200,230,0.6)",
                textShadow: checkInStage === "failed" ? "0 0 6px #ff4444" : "none",
              }}
            >
              {STAGE_LABEL[checkInStage]}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Trust Meter ── */}
      <AnimatePresence>
        {showBreakdown && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center py-2"
          >
            <NeuralTrustMeter
              score={score}
              scanning={isScanning}
              size={180}
            />

            {/* Trust level name */}
            <motion.div
              key={level.name}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3 px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-widest uppercase"
              style={{
                background: `${level.color}14`,
                border:     `1px solid ${level.color}44`,
                color:      level.color,
                textShadow: `0 0 8px ${level.color}`,
                boxShadow:  `0 0 12px ${level.color}22`,
              }}
            >
              {level.name}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Face scan indicator ── */}
      <AnimatePresence>
        {checkInStage === "face" && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="flex flex-col items-center gap-3 py-6"
          >
            <motion.div
              animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              style={{ color: "#ff6600", filter: "drop-shadow(0 0 8px #ff6600)" }}
            >
              <Camera size={44} />
            </motion.div>
            <span className="text-sm font-mono" style={{ color: "rgba(200,200,230,0.7)" }}>
              Biometric Ghost scanning…
            </span>
            <span className="text-xs font-mono" style={{ color: "rgba(150,150,180,0.5)" }}>
              Complete the camera challenge to continue
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Signal breakdown ── */}
      <AnimatePresence>
        {showBreakdown && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <TrustBreakdownPanel breakdown={scoreBreakdown} compact />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Neural Core alert ── */}
      <AnimatePresence>
        {showBreakdown && score > 0 && (
          <NeuralCoreAlert
            score={score}
            levelName={level.name}
            explanation={
              score >= 80  ? `Identity confirmed. All primary signals stable.`
              : score >= 60 ? `Partial signal lock. ${100 - score} point deficit. Monitoring elevated.`
              : score >= 40 ? `Weak signal integrity. Manual verification recommended.`
              : `Critical: identity cannot be confirmed. Check-in blocked.`
            }
            visible
          />
        )}
      </AnimatePresence>

      {/* ── Heartbeat timer (active session) ── */}
      <AnimatePresence>
        {sessionStatus === "temporary" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="rounded-xl overflow-hidden"
            style={{
              background: wasPartiallyFlagged
                ? "rgba(255,100,0,0.08)"
                : "rgba(0,229,255,0.06)",
              border: wasPartiallyFlagged
                ? "1px solid rgba(255,100,0,0.2)"
                : "1px solid rgba(0,229,255,0.15)",
            }}
          >
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-mono font-bold tracking-wider"
                  style={{ color: wasPartiallyFlagged ? "#ff6600" : "#00e5ff" }}
                >
                  ▸ HEARTBEAT ACTIVE
                </span>
                <span
                  className="text-xs font-mono"
                  style={{ color: wasPartiallyFlagged ? "#ff6600" : "#00e5ff" }}
                >
                  {formatTimer(timeLeft)} remaining
                </span>
              </div>

              {/* Progress bar */}
              <div
                className="h-1.5 rounded-full overflow-hidden"
                style={{ background: "rgba(255,255,255,0.06)" }}
              >
                <motion.div
                  className="h-full rounded-full"
                  animate={{ width: `${heartbeatPct}%` }}
                  style={{
                    background: wasPartiallyFlagged
                      ? "linear-gradient(90deg, #ff440044, #ff6600)"
                      : "linear-gradient(90deg, #00e5ff44, #00e5ff)",
                    boxShadow: wasPartiallyFlagged
                      ? "0 0 6px #ff660088"
                      : "0 0 6px #00e5ff88",
                  }}
                />
              </div>

              <div
                className="flex justify-between text-xs font-mono"
                style={{ color: "rgba(150,150,180,0.5)" }}
              >
                <span>Check-in</span>
                {entryTime && <span>Entry: {entryTime}</span>}
                <span style={{ color: geofenceElapsed >= geofenceRequired ? "#00ff88" : undefined }}>
                  {geofenceElapsed >= geofenceRequired ? "✓ CONFIRMED" : "Full Present"}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Confirmed ── */}
      <AnimatePresence>
        {sessionStatus === "final" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-xl p-4 text-center"
            style={{
              background: "rgba(0,255,136,0.06)",
              border:     "1px solid rgba(0,255,136,0.25)",
              boxShadow:  "0 0 20px rgba(0,255,136,0.08)",
            }}
          >
            <span
              className="text-sm font-mono font-bold tracking-widest uppercase"
              style={{ color: "#00ff88", textShadow: "0 0 10px #00ff88" }}
            >
              ✓ Attendance Confirmed
            </span>
            <p className="text-xs font-mono mt-1" style={{ color: "rgba(150,200,150,0.6)" }}>
              {wasPartiallyFlagged
                ? "Flagged → upgraded to Full Present"
                : "Full session completed. Signal locked."}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Register Face ID ── */}
      {checkInStage === "idle" && (
        <button
          onClick={onRegisterFace}
          className="w-full py-2.5 rounded-xl text-xs font-mono font-bold tracking-wider uppercase transition-all"
          style={{
            background:  "transparent",
            border:      "1px solid rgba(255,102,0,0.3)",
            color:       "#ff6600",
            letterSpacing: "0.1em",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = "rgba(255,102,0,0.08)";
            (e.currentTarget as HTMLElement).style.boxShadow = "0 0 12px rgba(255,102,0,0.2)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = "transparent";
            (e.currentTarget as HTMLElement).style.boxShadow = "none";
          }}
        >
          ▸ Register / Update Biometric Ghost
        </button>
      )}

      {/* ── Primary action button ── */}
      {checkInStage === "idle" && (
        <button
          onClick={onCheckIn}
          disabled={!activeSession}
          className="w-full py-3.5 rounded-xl font-mono font-black tracking-widest uppercase transition-all text-sm"
          style={
            activeSession
              ? {
                  background: "linear-gradient(135deg, #00e5ff22, #00ff8822)",
                  border:     "1px solid rgba(0,229,255,0.4)",
                  color:      "#00e5ff",
                  textShadow: "0 0 10px #00e5ff",
                  boxShadow:  "0 0 20px rgba(0,229,255,0.15)",
                }
              : {
                  background: "rgba(255,255,255,0.03)",
                  border:     "1px solid rgba(255,255,255,0.08)",
                  color:      "rgba(255,255,255,0.2)",
                  cursor:     "not-allowed",
                }
          }
          onMouseEnter={(e) => {
            if (!activeSession) return;
            (e.currentTarget as HTMLElement).style.boxShadow = "0 0 30px rgba(0,229,255,0.3)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.boxShadow = "0 0 20px rgba(0,229,255,0.15)";
          }}
        >
          {activeSession ? "▸ Initiate Secure Check-in" : "No Active Session"}
        </button>
      )}

      {/* ── Loading state ── */}
      {isScanning && (
        <div
          className="w-full py-3.5 rounded-xl flex items-center justify-center gap-2 text-sm font-mono"
          style={{
            background: "rgba(0,229,255,0.04)",
            border:     "1px solid rgba(0,229,255,0.12)",
            color:      "rgba(0,229,255,0.6)",
          }}
        >
          <Loader2 className="animate-spin" size={14} />
          {STAGE_LABEL[checkInStage]}
        </div>
      )}

      {/* ── Failed: retry ── */}
      {checkInStage === "failed" && (
        <button
          onClick={onRetry}
          className="w-full py-3.5 rounded-xl font-mono font-bold tracking-wider uppercase text-sm transition-all"
          style={{
            background: "rgba(255,68,68,0.08)",
            border:     "1px solid rgba(255,68,68,0.3)",
            color:      "#ff4444",
            textShadow: "0 0 6px #ff4444",
          }}
        >
          <RefreshCw size={14} className="inline mr-2" />
          Retry Neural Scan
        </button>
      )}
    </div>
  );
}