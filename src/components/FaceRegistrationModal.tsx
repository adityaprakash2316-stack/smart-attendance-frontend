// src/components/FaceRegistrationModal.tsx
//
// Lets a student capture and save their face embedding.
// Calls POST /students/{id}/register-face with { faceEmbedding: string }
//
// Props:
//   studentId  — the logged-in student's ID
//   onDone     — called when registration succeeds or student cancels

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, AlertTriangle, Loader2, X, RefreshCw } from "lucide-react";
import { loadFaceModels, getFaceDescriptor, descriptorToJson } from "@/lib/faceRecognition";
import { getApiBase } from "@/lib/api";
import { toast } from "sonner";

interface Props {
  studentId: number;
  onDone: () => void;
}

type Step = "loading" | "camera" | "capturing" | "saving" | "success" | "failed" | "no_face";

export default function FaceRegistrationModal({ studentId, onDone }: Props) {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [step,     setStep]     = useState<Step>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  // ── Assign srcObject AFTER <video> is in the DOM ──────────────────────────
  useEffect(() => {
    if (step === "camera" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [step]);

  // ── Load models + start camera ────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadFaceModels();
        if (!cancelled) await startCamera(cancelled);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "Failed to load face recognition";
          setErrorMsg(msg);
          setStep("failed");
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const startCamera = async (cancelled = false) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
      });
      if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;
      setStep("camera");
    } catch {
      setErrorMsg("Camera access denied. Please allow camera permission.");
      setStep("failed");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  useEffect(() => () => stopCamera(), []);

  // ── Capture face + save ───────────────────────────────────────────────────
  const handleCapture = async () => {
    if (!videoRef.current) return;
    setStep("capturing");
    setErrorMsg("");

    try {
      const descriptor = await getFaceDescriptor(videoRef.current);

      if (!descriptor) {
        setStep("no_face");
        return;
      }

      setStep("saving");
      const token = localStorage.getItem("token");
      const embeddingJson = descriptorToJson(descriptor);

      const res = await fetch(
        `${getApiBase()}/students/${studentId}/register-face`,
        {
          method: "POST",
          headers: {
            "Content-Type":  "application/json",
            Authorization:   `Bearer ${token}`,
          },
          body: JSON.stringify({ faceEmbedding: embeddingJson }),
        }
      );

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }

      stopCamera();
      setStep("success");
      toast.success("Face registered successfully!");
      setTimeout(onDone, 1500);

    } catch (err: unknown) {
      setStep("failed");
      setErrorMsg(err instanceof Error ? err.message : "Registration failed");
    }
  };

  const handleRetry = async () => {
    setErrorMsg("");
    setStep("loading");
    await startCamera();
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-sm bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-6">

        <button
          onClick={() => { stopCamera(); onDone(); }}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <X size={18} className="text-gray-500" />
        </button>

        <h2 className="text-xl font-bold text-center mb-1">Register Face ID</h2>
        <p className="text-center text-gray-400 text-xs mb-5">
          Centre your face in the oval, then tap Capture
        </p>

        {/* LOADING */}
        {step === "loading" && (
          <div className="flex flex-col items-center gap-4 py-10">
            <Loader2 size={44} className="text-teal-500 animate-spin" />
            <p className="text-sm text-gray-500">Preparing camera…</p>
          </div>
        )}

        {/* CAMERA */}
        {step === "camera" && (
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video ring-2 ring-teal-400">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-40 h-48 border-4 border-teal-400 rounded-full opacity-70" />
              </div>
            </div>
            <p className="text-xs text-center text-gray-400">
              Make sure your face is well-lit and centred.
            </p>
            <button
              onClick={handleCapture}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
            >
              <Camera size={16} /> Capture My Face
            </button>
            <button
              onClick={() => { stopCamera(); onDone(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        )}

        {/* CAPTURING / SAVING */}
        {(step === "capturing" || step === "saving") && (
          <div className="flex flex-col items-center gap-4 py-10">
            <Loader2 size={44} className="text-teal-500 animate-spin" />
            <p className="text-sm font-medium text-gray-700">
              {step === "capturing" ? "Detecting your face…" : "Saving to your profile…"}
            </p>
          </div>
        )}

        {/* SUCCESS */}
        {step === "success" && (
          <div className="flex flex-col items-center gap-4 py-10">
            <CheckCircle2 size={64} className="text-emerald-500" />
            <p className="text-lg font-bold text-emerald-700">Face Registered!</p>
            <p className="text-sm text-gray-400">You can now use Face ID for check-in.</p>
          </div>
        )}

        {/* NO FACE */}
        {step === "no_face" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <AlertTriangle size={56} className="text-amber-500" />
            <p className="text-base font-bold text-amber-700">No Face Detected</p>
            <p className="text-xs text-gray-400 text-center px-4">
              Ensure your face is well-lit and fully in frame.
            </p>
            <button onClick={handleRetry}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2">
              <RefreshCw size={15} /> Try Again
            </button>
            <button onClick={() => { stopCamera(); onDone(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm">
              Cancel
            </button>
          </div>
        )}

        {/* FAILED */}
        {step === "failed" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <AlertTriangle size={56} className="text-red-500" />
            <p className="text-base font-bold text-red-700">Registration Failed</p>
            <p className="text-xs text-gray-400 text-center px-4">{errorMsg}</p>
            <button onClick={handleRetry}
              className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm flex items-center justify-center gap-2">
              <RefreshCw size={15} /> Try Again
            </button>
            <button onClick={() => { stopCamera(); onDone(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm">
              Cancel
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
