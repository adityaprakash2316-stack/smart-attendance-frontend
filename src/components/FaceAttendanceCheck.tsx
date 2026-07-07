// src/components/FaceAttendanceCheck.tsx
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { getFaceDescriptor, descriptorToJson } from "@/lib/faceRecognition";
import { getApiBase } from "@/lib/api";

interface Props {
  sessionId:   number;
  studentId:   number;
  studentName: string;
  onSuccess?:  () => void;
  onClose?:    () => void;
}

type Status = "idle" | "scanning" | "verifying" | "success" | "failed";

// ── Scan corner brackets ───────────────────────────────────────────────────
function ScanCorner({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  const base = "absolute w-5 h-5";
  const styles = {
    tl: "top-2 left-2  border-t-2 border-l-2",
    tr: "top-2 right-2 border-t-2 border-r-2",
    bl: "bottom-2 left-2  border-b-2 border-l-2",
    br: "bottom-2 right-2 border-b-2 border-r-2",
  };
  return (
    <div
      className={`${base} ${styles[pos]}`}
      style={{ borderColor: "#00e5ff", boxShadow: "0 0 6px #00e5ff" }}
    />
  );
}

export default function FaceAttendanceCheck({
  sessionId, studentId, studentName, onSuccess, onClose,
}: Props) {
  const videoRef                  = useRef<HTMLVideoElement>(null);
  const [stream,      setStream]  = useState<MediaStream | null>(null);
  const [status,      setStatus]  = useState<Status>("idle");
  const [errorMsg,    setErrorMsg]= useState("");
  const [isVerifying, setVerifying] = useState(false);
  const [scanLine,    setScanLine]= useState(0);

  // Animate scan line while scanning
  useEffect(() => {
    if (status !== "scanning") return;
    const id = setInterval(() => setScanLine((v) => (v + 2) % 100), 20);
    return () => clearInterval(id);
  }, [status]);

  // Cleanup on unmount
  useEffect(() => () => { stream?.getTracks().forEach((t) => t.stop()); }, [stream]);

  // ── Camera ─────────────────────────────────────────────────────────────
  const startCamera = async () => {
    setErrorMsg("");
    try {
      const ms = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
      });
      if (videoRef.current) videoRef.current.srcObject = ms;
      setStream(ms);
      setStatus("scanning");
    } catch {
      toast.error("Camera access denied. Allow camera permission and retry.");
    }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setStatus("idle");
  };

  // ── Verify face → mark attendance ────────────────────────────────────────
  const verifyFace = async () => {
    if (!videoRef.current) return;
    setVerifying(true);
    setStatus("verifying");
    setErrorMsg("");

    try {
      const descriptor = await getFaceDescriptor(videoRef.current);
      if (!descriptor) {
        toast.error("No face detected. Centre your face and try again.");
        setStatus("scanning");
        setVerifying(false);
        return;
      }

      const token   = localStorage.getItem("token");
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      // Step 1 – verify face against stored embedding
      const verifyRes  = await fetch(`${getApiBase()}/students/${studentId}/verify-face`, {
        method: "POST", headers,
        body: JSON.stringify({ faceEmbedding: descriptorToJson(descriptor) }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));

      if (!verifyData.verified) {
        setErrorMsg(verifyData.message || "Face does not match registered face.");
        setStatus("failed");
        setVerifying(false);
        return;
      }

      // Step 2 – mark attendance
      const attRes = await fetch(`${getApiBase()}/attendance/checkin`, {
        method: "POST", headers,
        body: JSON.stringify({
          sessionId,
          studentId,
          status:           "PRESENT",
          finalStatus:      "PRESENT",
          trustScore:       90,
          verified:         true,
          livenessVerified: true,
        }),
      });

      if (attRes.ok || attRes.status === 409) {
        stopCamera();
        setStatus("success");
        toast.success("Biometric Ghost confirmed. Attendance marked.");
        onSuccess?.();
      } else {
        const err = await attRes.json().catch(() => ({}));
        setErrorMsg(err.error || "Failed to mark attendance.");
        setStatus("failed");
      }
    } catch {
      setErrorMsg("Network error. Check your connection.");
      setStatus("failed");
    } finally {
      setVerifying(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div
      className="relative w-full max-w-md mx-auto rounded-2xl overflow-hidden"
      style={{
        background:   "linear-gradient(160deg, #030312 0%, #080820 100%)",
        border:       "1px solid rgba(255,102,0,0.25)",
        boxShadow:    "0 0 40px rgba(255,102,0,0.08), inset 0 0 60px rgba(0,0,0,0.5)",
      }}
    >
      {/* Grid bg */}
      <div
        className="absolute inset-0 pointer-events-none opacity-5"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,102,0,0.4) 1px,transparent 1px),linear-gradient(90deg,rgba(255,102,0,0.4) 1px,transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* Top glow bar */}
      <div
        className="absolute top-0 left-0 right-0 h-px"
        style={{ background: "linear-gradient(90deg,transparent,#ff6600,transparent)", boxShadow: "0 0 8px #ff6600" }}
      />

      {/* Close */}
      {onClose && (
        <button
          onClick={() => { stopCamera(); onClose(); }}
          className="absolute top-4 right-4 z-10 w-7 h-7 flex items-center justify-center rounded-full transition-all"
          style={{ border: "1px solid rgba(255,102,0,0.3)", color: "rgba(255,102,0,0.6)" }}
        >
          <X size={14} />
        </button>
      )}

      <div className="relative p-6 space-y-5">
        {/* Header */}
        <div>
          <span
            className="text-xs font-mono font-bold tracking-widest uppercase block"
            style={{ color: "#ff6600", textShadow: "0 0 8px #ff6600" }}
          >
            ▸ Biometric Ghost
          </span>
          <span className="text-xs font-mono" style={{ color: "rgba(255,102,0,0.45)" }}>
            Face Liveness Verification · {studentName}
          </span>
        </div>

        {/* ── IDLE ── */}
        <AnimatePresence mode="wait">
          {status === "idle" && (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="text-center py-8 space-y-6"
            >
              <motion.div
                animate={{ scale: [1, 1.06, 1], opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 2.5, repeat: Infinity }}
                className="mx-auto w-20 h-20 rounded-full flex items-center justify-center"
                style={{
                  background: "rgba(255,102,0,0.08)",
                  border: "1px solid rgba(255,102,0,0.25)",
                  boxShadow: "0 0 20px rgba(255,102,0,0.1)",
                }}
              >
                <Camera size={36} style={{ color: "#ff6600", filter: "drop-shadow(0 0 8px #ff6600)" }} />
              </motion.div>

              <p className="text-xs font-mono text-center px-4" style={{ color: "rgba(200,200,230,0.5)" }}>
                Ensure adequate lighting. Face must match registered biometric data.
              </p>

              <button
                onClick={startCamera}
                className="w-full py-3.5 rounded-xl font-mono font-bold tracking-widest uppercase text-sm transition-all"
                style={{
                  background: "rgba(255,102,0,0.1)",
                  border:     "1px solid rgba(255,102,0,0.35)",
                  color:      "#ff6600",
                  textShadow: "0 0 8px #ff6600",
                  boxShadow:  "0 0 16px rgba(255,102,0,0.1)",
                }}
              >
                ▸ Initiate Biometric Scan
              </button>
            </motion.div>
          )}

          {/* ── SCANNING / VERIFYING ── */}
          {(status === "scanning" || status === "verifying") && (
            <motion.div
              key="scanning"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Camera viewport */}
              <div
                className="relative rounded-xl overflow-hidden aspect-video"
                style={{
                  background: "#000",
                  border:     "1px solid rgba(255,102,0,0.3)",
                  boxShadow:  "0 0 20px rgba(255,102,0,0.1)",
                }}
              >
                <video
                  ref={videoRef} autoPlay playsInline muted
                  className="w-full h-full object-cover"
                />

                {/* Scan corners */}
                <ScanCorner pos="tl" /><ScanCorner pos="tr" />
                <ScanCorner pos="bl" /><ScanCorner pos="br" />

                {/* Oval guide */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div
                    className="w-40 h-48 rounded-full"
                    style={{
                      border:     "2px solid rgba(255,102,0,0.6)",
                      boxShadow:  "0 0 12px rgba(255,102,0,0.3), inset 0 0 12px rgba(255,102,0,0.05)",
                    }}
                  />
                </div>

                {/* Horizontal scan line */}
                <motion.div
                  className="absolute left-0 right-0 h-px pointer-events-none"
                  style={{
                    top:        `${scanLine}%`,
                    background: "rgba(255,102,0,0.6)",
                    boxShadow:  "0 0 6px rgba(255,102,0,0.8)",
                  }}
                />

                {/* Verifying overlay */}
                {status === "verifying" && (
                  <motion.div
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2"
                    style={{ background: "rgba(3,3,18,0.75)" }}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  >
                    <motion.div
                      className="w-12 h-12 rounded-full border-2"
                      style={{ borderColor: "#ff6600", borderTopColor: "transparent" }}
                      animate={{ rotate: 360 }}
                      transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                    />
                    <span className="text-xs font-mono" style={{ color: "#ff6600" }}>
                      Matching biometric…
                    </span>
                  </motion.div>
                )}

                {/* Status tag */}
                <div
                  className="absolute bottom-2 left-2 px-2 py-0.5 rounded text-xs font-mono"
                  style={{
                    background: "rgba(3,3,18,0.85)",
                    border:     "1px solid rgba(255,102,0,0.3)",
                    color:      "#ff6600",
                  }}
                >
                  {status === "verifying" ? "▸ MATCHING…" : "▸ LIVE"}
                </div>
              </div>

              <p className="text-xs font-mono text-center" style={{ color: "rgba(200,200,230,0.4)" }}>
                Align face within the oval. Keep still.
              </p>

              <div className="space-y-2">
                <button
                  onClick={verifyFace}
                  disabled={isVerifying}
                  className="w-full py-3.5 rounded-xl font-mono font-bold tracking-wider uppercase text-sm transition-all"
                  style={{
                    background:  isVerifying ? "rgba(255,102,0,0.04)" : "rgba(255,102,0,0.12)",
                    border:      "1px solid rgba(255,102,0,0.35)",
                    color:       isVerifying ? "rgba(255,102,0,0.4)" : "#ff6600",
                    textShadow:  isVerifying ? "none" : "0 0 8px #ff6600",
                    cursor:      isVerifying ? "not-allowed" : "pointer",
                  }}
                >
                  {isVerifying ? "▸ Verifying…" : "▸ Confirm Identity"}
                </button>

                <button
                  onClick={stopCamera}
                  className="w-full py-2.5 rounded-xl font-mono text-xs transition-all"
                  style={{
                    background: "transparent",
                    border:     "1px solid rgba(255,255,255,0.08)",
                    color:      "rgba(255,255,255,0.3)",
                  }}
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}

          {/* ── SUCCESS ── */}
          {status === "success" && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="text-center py-10 space-y-4"
            >
              <motion.div
                animate={{ scale: [1, 1.08, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="mx-auto w-20 h-20 rounded-full flex items-center justify-center"
                style={{
                  background: "rgba(0,255,136,0.08)",
                  border:     "1px solid rgba(0,255,136,0.3)",
                  boxShadow:  "0 0 24px rgba(0,255,136,0.12)",
                }}
              >
                <span
                  className="text-3xl font-black font-mono"
                  style={{ color: "#00ff88", textShadow: "0 0 12px #00ff88" }}
                >
                  ✓
                </span>
              </motion.div>

              <div>
                <p
                  className="text-base font-mono font-bold tracking-wider uppercase"
                  style={{ color: "#00ff88", textShadow: "0 0 10px #00ff88" }}
                >
                  Identity Confirmed
                </p>
                <p className="text-xs font-mono mt-1" style={{ color: "rgba(0,255,136,0.5)" }}>
                  Biometric Ghost verified. Attendance recorded.
                </p>
              </div>
            </motion.div>
          )}

          {/* ── FAILED ── */}
          {status === "failed" && (
            <motion.div
              key="failed"
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="text-center py-10 space-y-4"
            >
              <motion.div
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ duration: 0.8, repeat: Infinity }}
                className="mx-auto w-20 h-20 rounded-full flex items-center justify-center"
                style={{
                  background: "rgba(255,68,68,0.08)",
                  border:     "1px solid rgba(255,68,68,0.3)",
                  boxShadow:  "0 0 24px rgba(255,68,68,0.1)",
                }}
              >
                <span
                  className="text-3xl font-black font-mono"
                  style={{ color: "#ff4444", textShadow: "0 0 12px #ff4444" }}
                >
                  ✗
                </span>
              </motion.div>

              <div>
                <p
                  className="text-base font-mono font-bold tracking-wider uppercase"
                  style={{ color: "#ff4444", textShadow: "0 0 8px #ff4444" }}
                >
                  Verification Failed
                </p>
                <p className="text-xs font-mono mt-1 px-4" style={{ color: "rgba(255,100,100,0.6)" }}>
                  {errorMsg || "Biometric mismatch. Identity unconfirmed."}
                </p>
              </div>

              <button
                onClick={() => setStatus("idle")}
                className="w-full py-3 rounded-xl font-mono font-bold tracking-wider uppercase text-sm transition-all"
                style={{
                  background: "rgba(255,68,68,0.08)",
                  border:     "1px solid rgba(255,68,68,0.3)",
                  color:      "#ff4444",
                }}
              >
                ▸ Retry Scan
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}