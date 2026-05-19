// src/components/FaceAttendanceCheck.tsx
import { useState, useRef, useEffect } from "react";
import { Camera, CheckCircle, AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getFaceDescriptor, descriptorToJson } from "@/lib/faceRecognition";
import { getApiBase } from "@/lib/api";

interface Props {
  sessionId: number;
  studentId: number;
  studentName: string;
  onSuccess?: () => void;
  onClose?: () => void;
}

export default function FaceAttendanceCheck({
  sessionId, studentId, studentName, onSuccess, onClose,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream]         = useState<MediaStream | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [status, setStatus]         = useState<"idle" | "scanning" | "success" | "failed">("idle");
  const [errorMsg, setErrorMsg]     = useState("");

  // ── Camera ────────────────────────────────────────────────────────────────
  const startCamera = async () => {
    setErrorMsg("");
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
      });
      if (videoRef.current) videoRef.current.srcObject = mediaStream;
      setStream(mediaStream);
      setStatus("scanning");
    } catch {
      toast.error("Camera access denied. Please allow camera permission.");
    }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach(t => t.stop());
    setStream(null);
    setStatus("idle");
  };

  useEffect(() => {
    return () => { stream?.getTracks().forEach(t => t.stop()); };
  }, [stream]);

  // ── Verify face → mark attendance ─────────────────────────────────────────
  const verifyFace = async () => {
    if (!videoRef.current) return;
    setIsVerifying(true);
    setErrorMsg("");

    try {
      // Step 1: get live descriptor
      const descriptor = await getFaceDescriptor(videoRef.current);
      if (!descriptor) {
        toast.error("No face detected. Centre your face and try again.");
        setIsVerifying(false);
        return;
      }

      const token = localStorage.getItem("token");
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      // Step 2: verify face against stored embedding
      const verifyRes = await fetch(`${getApiBase()}/students/${studentId}/verify-face`, {
        method: "POST",
        headers,
        body: JSON.stringify({ faceEmbedding: descriptorToJson(descriptor) }),
      });

      const verifyData = await verifyRes.json().catch(() => ({}));

      if (!verifyData.verified) {
        setErrorMsg(verifyData.message || "Face does not match registered face.");
        setStatus("failed");
        return;
      }

      // Step 3: mark attendance
      const attendanceRes = await fetch(`${getApiBase()}/attendance/checkin`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          sessionId,
          studentId,
          status: "PRESENT",
          finalStatus: "PRESENT",
          trustScore: 90,
          verified: true,
        }),
      });

      if (attendanceRes.ok || attendanceRes.status === 409) {
        // 409 = already checked in, still treat as success
        stopCamera();
        setStatus("success");
        toast.success("✅ Attendance marked via Face Recognition!");
        onSuccess?.();
      } else {
        const err = await attendanceRes.json().catch(() => ({}));
        setErrorMsg(err.error || "Failed to mark attendance.");
        setStatus("failed");
      }
    } catch {
      setErrorMsg("Network error. Please check your connection.");
      setStatus("failed");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="relative w-full max-w-md mx-auto bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-6">

      {/* Close button */}
      {onClose && (
        <button onClick={() => { stopCamera(); onClose(); }}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
          <X size={18} className="text-gray-500" />
        </button>
      )}

      <h2 className="text-2xl font-bold text-center mb-1">Face Check-in</h2>
      <p className="text-center text-gray-500 text-sm mb-6">{studentName}</p>

      {/* ── IDLE ── */}
      {status === "idle" && (
        <div className="text-center py-6 space-y-6">
          <div className="mx-auto w-24 h-24 bg-purple-100 rounded-full flex items-center justify-center">
            <Camera size={44} className="text-purple-600" />
          </div>
          <p className="text-sm text-gray-500 px-4">
            Make sure you're in good lighting. Your face must match your registered photo.
          </p>
          <Button onClick={startCamera} size="lg" className="w-full bg-purple-600 hover:bg-purple-700 text-white">
            Start Face Verification
          </Button>
        </div>
      )}

      {/* ── SCANNING ── */}
      {status === "scanning" && (
        <div className="space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-video ring-2 ring-purple-400">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            {/* Oval guide overlay */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-48 h-56 border-4 border-purple-400 rounded-full opacity-60" />
            </div>
          </div>
          <p className="text-xs text-center text-gray-400">
            Align your face within the oval, then click Verify.
          </p>
          <Button onClick={verifyFace} disabled={isVerifying}
            className="w-full bg-purple-600 hover:bg-purple-700 text-white">
            {isVerifying ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4" />
                Verifying...
              </span>
            ) : "Verify & Mark Attendance"}
          </Button>
          <Button onClick={stopCamera} variant="outline" className="w-full">Cancel</Button>
        </div>
      )}

      {/* ── SUCCESS ── */}
      {status === "success" && (
        <div className="text-center py-12 space-y-4">
          <CheckCircle size={80} className="mx-auto text-green-500" />
          <h3 className="text-2xl font-bold text-green-600">Attendance Marked!</h3>
          <p className="text-gray-500 text-sm">You have been marked present via Face Recognition.</p>
        </div>
      )}

      {/* ── FAILED ── */}
      {status === "failed" && (
        <div className="text-center py-12 space-y-4">
          <AlertCircle size={80} className="mx-auto text-red-500" />
          <h3 className="text-xl font-bold text-red-600">Verification Failed</h3>
          <p className="text-gray-500 text-sm">{errorMsg || "Face does not match. Please try again."}</p>
          <Button onClick={() => setStatus("idle")} variant="outline" className="w-full">Try Again</Button>
        </div>
      )}
    </div>
  );
}