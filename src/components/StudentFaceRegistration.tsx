// src/components/StudentFaceRegistration.tsx
import { useState, useRef, useEffect } from "react";
import { Camera, CheckCircle, AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getFaceDescriptor, descriptorToJson } from "@/lib/faceRecognition";
import { getApiBase } from "@/lib/api";

interface Props {
  studentId: number;
  onFaceRegistered?: () => void;
  onClose?: () => void;
}

export default function StudentFaceRegistration({ studentId, onFaceRegistered, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream]         = useState<MediaStream | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [step, setStep]             = useState<"idle" | "camera" | "success" | "error">("idle");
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
      setStep("camera");
    } catch {
      toast.error("Camera access denied. Please allow camera permission.");
    }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach(t => t.stop());
    setStream(null);
    setStep("idle");
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => { stream?.getTracks().forEach(t => t.stop()); };
  }, [stream]);

  // ── Capture + Save ────────────────────────────────────────────────────────
  const captureAndSave = async () => {
    if (!videoRef.current) return;
    setIsCapturing(true);
    setErrorMsg("");

    try {
      const descriptor = await getFaceDescriptor(videoRef.current);

      if (!descriptor) {
        toast.error("No face detected. Please centre your face and try again.");
        setIsCapturing(false);
        return;
      }

      const token = localStorage.getItem("token");

      const res = await fetch(`${getApiBase()}/students/${studentId}/register-face`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ faceEmbedding: descriptorToJson(descriptor) }),
      });

      if (res.ok) {
        stopCamera();
        setStep("success");
        toast.success("Face registered successfully!");
        onFaceRegistered?.();
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.error || "Failed to save face to server.");
        setStep("error");
      }
    } catch {
      setErrorMsg("Network error. Please check your connection.");
      setStep("error");
    } finally {
      setIsCapturing(false);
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

      <h2 className="text-2xl font-bold text-center mb-1">Face Registration</h2>
      <p className="text-center text-gray-500 text-sm mb-6">Register once for fast attendance</p>

      {/* ── IDLE ── */}
      {step === "idle" && (
        <div className="text-center space-y-6 py-6">
          <div className="mx-auto w-24 h-24 bg-teal-100 rounded-full flex items-center justify-center">
            <Camera size={44} className="text-teal-600" />
          </div>
          <p className="text-sm text-gray-500 px-4">
            Make sure you're in a well-lit area and your face is clearly visible.
          </p>
          <Button onClick={startCamera} size="lg" className="w-full bg-teal-600 hover:bg-teal-700 text-white">
            Open Camera
          </Button>
        </div>
      )}

      {/* ── CAMERA ── */}
      {step === "camera" && (
        <div className="space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-video ring-2 ring-teal-400">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            {/* Overlay guide */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-48 h-56 border-4 border-teal-400 rounded-full opacity-60" />
            </div>
          </div>
          <p className="text-xs text-center text-gray-400">
            Align your face within the oval guide, then click Capture.
          </p>
          <Button onClick={captureAndSave} disabled={isCapturing}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white">
            {isCapturing ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4" />
                Processing...
              </span>
            ) : "Capture & Register Face"}
          </Button>
          <Button onClick={stopCamera} variant="outline" className="w-full">Cancel</Button>
        </div>
      )}

      {/* ── SUCCESS ── */}
      {step === "success" && (
        <div className="text-center py-10 space-y-4">
          <CheckCircle size={80} className="mx-auto text-green-500" />
          <h3 className="text-2xl font-bold text-green-600">Face Registered!</h3>
          <p className="text-gray-500 text-sm">You can now use face recognition for attendance.</p>
          <Button onClick={() => setStep("idle")} variant="outline" className="w-full">
            Register Again
          </Button>
        </div>
      )}

      {/* ── ERROR ── */}
      {step === "error" && (
        <div className="text-center py-10 space-y-4">
          <AlertCircle size={80} className="mx-auto text-red-500" />
          <h3 className="text-xl font-bold text-red-600">Registration Failed</h3>
          <p className="text-gray-500 text-sm">{errorMsg}</p>
          <Button onClick={() => setStep("idle")} variant="outline" className="w-full">Try Again</Button>
        </div>
      )}
    </div>
  );
}