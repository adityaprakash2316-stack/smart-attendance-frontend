import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, ShieldX, Clock, Camera,
  CheckCircle2, XCircle, Loader2, AlertTriangle,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
 
interface Props {
  verificationSessionId: number;
  timeoutSeconds:        number;
  expiresAt:             string;
  subject:               string;
  teacherName:           string;
  studentId:             number;
  onDone: () => void;  // called after submit or timeout
}
 
type Phase = "idle" | "scanning" | "submitting" | "success" | "failed" | "expired";
 
export default function VerificationPopup({
  verificationSessionId,
  timeoutSeconds,
  expiresAt,
  subject,
  teacherName,
  studentId,
  onDone,
}: Props) {
  const videoRef    = useRef<HTMLVideoElement>(null);
  const streamRef   = useRef<MediaStream | null>(null);
  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
 
  const [phase,       setPhase]       = useState<Phase>("idle");
  const [timeLeft,    setTimeLeft]    = useState(timeoutSeconds);
  const [errorMsg,    setErrorMsg]    = useState("");
 
  // ── Countdown ─────────────────────────────────────────────────────────────
 
  useEffect(() => {
    const end = new Date(expiresAt).getTime();
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.round((end - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(timerRef.current!);
        setPhase(p => (p === "idle" || p === "scanning") ? "expired" : p);
      }
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [expiresAt]);
 
  // ── Camera ────────────────────────────────────────────────────────────────
 
  const startCamera = useCallback(async () => {
    setPhase("scanning");
    setErrorMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 320, height: 240 },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setErrorMsg("Camera access denied. Please allow camera and try again.");
      setPhase("idle");
    }
  }, []);
 
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);
 
  useEffect(() => () => stopCamera(), [stopCamera]);
 
  // ── Capture & submit ──────────────────────────────────────────────────────
 
  const captureAndSubmit = useCallback(async () => {
    if (!videoRef.current || phase !== "scanning") return;
    setPhase("submitting");
    stopCamera();
 
    try {
      // Capture frame from video to canvas
      const canvas = document.createElement("canvas");
      canvas.width  = videoRef.current.videoWidth  || 320;
      canvas.height = videoRef.current.videoHeight || 240;
      canvas.getContext("2d")?.drawImage(videoRef.current, 0, 0);
 
      // Use face-api.js (already integrated in the project)
      // @ts-ignore — face-api is loaded globally
      const faceapi = window.faceapi;
      if (!faceapi) throw new Error("face-api not loaded");
 
      const detection = await faceapi
        .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();
 
      if (!detection) {
        setErrorMsg("No face detected. Please look directly at the camera.");
        setPhase("scanning");
        await startCamera();
        return;
      }
 
      const embeddingJson = JSON.stringify(Array.from(detection.descriptor));
 
      const res = await apiFetch(`/verification/${verificationSessionId}/respond`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ studentId, faceEmbedding: embeddingJson }),
      });
 
      if (res.status === "VERIFIED") {
        setPhase("success");
        toast.success("Identity verified! ✅");
        setTimeout(onDone, 2500);
      } else {
        setPhase("failed");
        setErrorMsg("Face did not match. Contact your teacher if this is an error.");
        toast.error("Verification failed");
        setTimeout(onDone, 3000);
      }
    } catch (err: any) {
      const msg = err?.message || "Verification failed. Please try again.";
      setErrorMsg(msg);
      setPhase("scanning");
      await startCamera();
    }
  }, [phase, verificationSessionId, studentId, onDone, startCamera, stopCamera]);
 
  // ── Timer colour ──────────────────────────────────────────────────────────
 
  const timerColor =
    timeLeft > 30 ? "text-emerald-600" :
    timeLeft > 10 ? "text-amber-500"   :
                    "text-red-500";
 
  // ── Render ────────────────────────────────────────────────────────────────
 
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1,    y: 0  }}
        exit={{    opacity: 0, scale: 0.92, y: 20 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
      >
        {/* Header */}
        <div className="bg-slate-900 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-white" />
            <span className="text-white font-bold text-sm">Presence Verification</span>
          </div>
          <div className={`flex items-center gap-1.5 font-mono font-bold text-sm ${timerColor}`}>
            <Clock size={14} />
            {String(Math.floor(timeLeft / 60)).padStart(2, "0")}:
            {String(timeLeft % 60).padStart(2, "0")}
          </div>
        </div>
 
        {/* Body */}
        <div className="p-6 space-y-4">
 
          {/* Info */}
          <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
            <p className="text-xs font-semibold text-blue-800">
              {teacherName} has requested identity verification
            </p>
            {subject && (
              <p className="text-xs text-blue-600 mt-0.5">Subject: {subject}</p>
            )}
          </div>
 
          {/* Phase: idle */}
          {phase === "idle" && (
            <div className="text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
                <Camera size={24} className="text-slate-600" />
              </div>
              <p className="text-sm text-slate-600">
                Look into your camera to verify you are physically present.
              </p>
              {errorMsg && (
                <p className="text-xs text-red-500 flex items-center justify-center gap-1">
                  <AlertTriangle size={11} /> {errorMsg}
                </p>
              )}
              <button
                onClick={startCamera}
                disabled={timeLeft === 0}
                className="w-full bg-slate-900 hover:bg-slate-700 disabled:opacity-40 text-white text-sm font-bold py-2.5 rounded-xl transition-all"
              >
                Start Face Scan
              </button>
            </div>
          )}
 
          {/* Phase: scanning */}
          {phase === "scanning" && (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden bg-black aspect-video">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                {/* Face guide overlay */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-32 h-40 border-2 border-white/60 rounded-full" />
                </div>
              </div>
              {errorMsg && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertTriangle size={11} /> {errorMsg}
                </p>
              )}
              <button
                onClick={captureAndSubmit}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <Camera size={15} /> Capture &amp; Verify
              </button>
            </div>
          )}
 
          {/* Phase: submitting */}
          {phase === "submitting" && (
            <div className="text-center py-6 space-y-3">
              <Loader2 size={32} className="animate-spin text-slate-600 mx-auto" />
              <p className="text-sm text-slate-600 font-medium">Verifying your identity…</p>
            </div>
          )}
 
          {/* Phase: success */}
          {phase === "success" && (
            <div className="text-center py-6 space-y-3">
              <CheckCircle2 size={40} className="text-emerald-500 mx-auto" />
              <p className="text-base font-bold text-emerald-700">Identity Verified!</p>
              <p className="text-xs text-slate-500">Your teacher has been notified.</p>
            </div>
          )}
 
          {/* Phase: failed */}
          {phase === "failed" && (
            <div className="text-center py-6 space-y-3">
              <XCircle size={40} className="text-red-500 mx-auto" />
              <p className="text-base font-bold text-red-700">Verification Failed</p>
              <p className="text-xs text-slate-500">{errorMsg}</p>
            </div>
          )}
 
          {/* Phase: expired */}
          {phase === "expired" && (
            <div className="text-center py-6 space-y-3">
              <ShieldX size={40} className="text-amber-500 mx-auto" />
              <p className="text-base font-bold text-amber-700">Time's Up</p>
              <p className="text-xs text-slate-500">
                You didn't verify in time. Your teacher has been notified.
              </p>
              <button
                onClick={onDone}
                className="mt-2 text-xs text-slate-500 underline"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
 
        {/* Progress bar */}
        <div className="h-1 bg-slate-100">
          <motion.div
            className={`h-full transition-colors duration-1000 ${
              timeLeft > 30 ? "bg-emerald-500" :
              timeLeft > 10 ? "bg-amber-400"   :
                              "bg-red-500"
            }`}
            style={{ width: `${(timeLeft / timeoutSeconds) * 100}%` }}
            transition={{ duration: 1, ease: "linear" }}
          />
        </div>
      </motion.div>
    </div>
  );
}
 