// src/components/FaceVerificationModal.tsx
import { useEffect, useRef, useState } from "react";
import {
  Camera, CheckCircle2, AlertTriangle,
  Loader2, X, RefreshCw, Eye,
} from "lucide-react";
import { loadFaceModels, getFaceDescriptor, compareFaceWithStored } from "@/lib/faceRecognition";
import {
  getRandomChallenge, challengeLabel,
  runLivenessCheck, LivenessChallenge,
} from "@/lib/livenessDetection";
import { getApiBase } from "@/lib/api";
import { toast } from "sonner";

interface Props {
  studentId:  number;
  onVerified: (matched: boolean, livenessChallenge: string) => void;
  onClose:    () => void;
}

type Step =
  | "loading"
  | "liveness"
  | "liveness_checking"
  | "camera"
  | "verifying"
  | "success"
  | "failed"
  | "no_face"
  | "not_registered";

export default function FaceVerificationModal({ studentId, onVerified, onClose }: Props) {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [step,             setStep]             = useState<Step>("loading");
  const [errorMsg,         setErrorMsg]         = useState("");
  const [storedEmbedding,  setStoredEmbedding]  = useState<string | null>(null);
  const [attempts,         setAttempts]         = useState(0);
  const [challenge,        setChallenge]        = useState<LivenessChallenge>("blink");
  const [livenessProgress, setLivenessProgress] = useState("");

  const MAX_ATTEMPTS = 5;           // ← was 3
  const MATCH_THRESHOLD = 0.6;      // ← was 0.5 (higher = more lenient)

  useEffect(() => {
    if (
      (step === "liveness" || step === "liveness_checking" || step === "camera") &&
      videoRef.current &&
      streamRef.current
    ) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [step]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = localStorage.getItem("token");
        const [, res] = await Promise.all([
          loadFaceModels(),
          fetch(`${getApiBase()}/students/${studentId}/face-embedding`, {
            headers: { Authorization: `Bearer ${token}`, "ngrok-skip-browser-warning": "true" },
          }),
        ]);

        if (cancelled) return;

        if (res.status === 404) { setStep("not_registered"); return; }

        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
          throw new Error(`Server returned non-JSON (status ${res.status}).`);
        }
        if (!res.ok) throw new Error(`HTTP ${res.status} — Failed to fetch face data`);

        const data = await res.json();
        const embedding: string | null =
          data.faceEmbedding  && data.faceEmbedding  !== "" ? data.faceEmbedding  :
          data.face_embedding && data.face_embedding !== "" ? data.face_embedding :
          null;

        if (!embedding) { setStep("not_registered"); return; }

        setStoredEmbedding(embedding);
        await startCamera(cancelled);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "Failed to load face recognition";
          console.error("[FaceVerification] init error:", msg);
          setErrorMsg(msg);
          setStep("failed");
        }
      }
    })();
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startCamera = async (cancelled = false) => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
      });
      if (cancelled) { mediaStream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = mediaStream;
      setChallenge(getRandomChallenge());
      setLivenessProgress("");
      setStep("liveness");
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

  const handleLivenessStart = async () => {
    if (!videoRef.current) {
      toast.error("Camera not ready. Please wait a moment and try again.");
      return;
    }
    setStep("liveness_checking");
    setLivenessProgress("Starting…");

    const result = await runLivenessCheck(
      videoRef.current,
      challenge,
      (msg) => setLivenessProgress(msg),
      // ← 15 seconds instead of 8
    );

    if (result.passed) {
      setStep("camera");
    } else {
      setAttempts(prev => prev + 1);
      setErrorMsg(result.reason || "Liveness check failed. Please try again.");
      setStep("failed");
    }
  };

  // Skip liveness and go straight to face verification
  const skipLiveness = () => {
    setStep("camera");
  };

  const verifyFace = async () => {
    if (!videoRef.current) {
      toast.error("Camera not ready. Please wait a moment and try again.");
      return;
    }
    if (!storedEmbedding) {
      toast.error("No stored face data found. Please register your face first.");
      setStep("not_registered");
      return;
    }

    setStep("verifying");
    setErrorMsg("");

    try {
      const descriptor = await getFaceDescriptor(videoRef.current);
      if (!descriptor) { setAttempts(prev => prev + 1); setStep("no_face"); return; }

      const matched = compareFaceWithStored(storedEmbedding, descriptor, MATCH_THRESHOLD);
      stopCamera();

      if (matched) {
        setStep("success");
        setTimeout(() => onVerified(true, challenge), 900);
      } else {
        setAttempts(prev => prev + 1);
        setStep("failed");
        setErrorMsg("Face did not match. Please ensure good lighting and try again.");
      }
    } catch (err: unknown) {
      setAttempts(prev => prev + 1);
      setStep("failed");
      setErrorMsg(err instanceof Error ? err.message : "Verification error");
    }
  };

  const handleRetry = async () => {
    if (attempts >= MAX_ATTEMPTS) {
      toast.error("Too many failed attempts. Check-in blocked.");
      onVerified(false, "");
      return;
    }
    setErrorMsg("");
    setStep("loading");
    await startCamera();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-sm bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-6">

        <button
          onClick={() => { stopCamera(); onClose(); }}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <X size={18} className="text-gray-500" />
        </button>

        <h2 className="text-xl font-bold text-center mb-1">Face Verification</h2>
        <p className="text-center text-gray-400 text-xs mb-5">
          Anti-spoofing liveness check required
        </p>

        {/* LOADING */}
        {step === "loading" && (
          <div className="flex flex-col items-center gap-4 py-10">
            <Loader2 size={44} className="text-teal-500 animate-spin" />
            <p className="text-sm text-gray-500">Loading face recognition…</p>
          </div>
        )}

        {/* LIVENESS CHALLENGE */}
        {(step === "liveness" || step === "liveness_checking") && (
          <div className="space-y-4">
            {attempts > 0 && (
              <div className="text-center text-xs text-amber-600 font-medium">
                Attempt {attempts + 1} of {MAX_ATTEMPTS}
              </div>
            )}

            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video ring-2 ring-purple-400">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-40 h-48 border-4 border-purple-400 rounded-full opacity-70" />
              </div>
              <div className="absolute bottom-3 left-0 right-0 flex justify-center">
                <span className="bg-black/70 text-white text-xs font-semibold px-3 py-1.5 rounded-full">
                  {step === "liveness_checking"
                    ? livenessProgress || "Checking…"
                    : challengeLabel(challenge)}
                </span>
              </div>
            </div>

            <div className="bg-purple-50 border border-purple-200 rounded-xl px-4 py-3 text-center">
              <p className="text-sm font-bold text-purple-700 flex items-center justify-center gap-2">
                <Eye size={15} /> Liveness Challenge
              </p>
              <p className="text-sm text-purple-600 mt-1 font-semibold">
                {challengeLabel(challenge)}
              </p>
              <p className="text-xs text-purple-400 mt-1">You have 15 seconds</p>{/* ← was 8 */}
            </div>

            {step === "liveness" && (
              <>
                <button
                  onClick={handleLivenessStart}
                  className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                >
                  <Eye size={16} /> Start Challenge
                </button>

                {/* ← New skip button */}
                <button
                  onClick={skipLiveness}
                  className="w-full py-2.5 rounded-xl border border-purple-200 text-purple-500 text-sm hover:bg-purple-50 transition-all"
                >
                  Skip Liveness → Just Verify Face
                </button>
              </>
            )}

            {step === "liveness_checking" && (
              <div className="w-full py-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-700 font-medium text-sm flex items-center justify-center gap-2">
                <Loader2 className="animate-spin" size={15} />
                {livenessProgress || "Detecting…"}
              </div>
            )}

            <button
              onClick={() => { stopCamera(); onClose(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm hover:bg-gray-50 transition-all"
            >
              Cancel
            </button>
          </div>
        )}

        {/* CAMERA — after liveness passed */}
        {step === "camera" && (
          <div className="space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-center text-xs text-emerald-700 font-semibold">
              ✓ Liveness verified — now verify your face
            </div>

            {attempts > 0 && (
              <div className="text-center text-xs text-amber-600 font-medium">
                Attempt {attempts + 1} of {MAX_ATTEMPTS}
              </div>
            )}

            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video ring-2 ring-teal-400">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-40 h-48 border-4 border-teal-400 rounded-full opacity-70" />
              </div>
            </div>

            <p className="text-xs text-center text-gray-400">
              Centre your face in the oval, ensure good lighting, then tap Verify.
            </p>

            <button
              onClick={verifyFace}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
            >
              <Camera size={16} /> Verify My Face
            </button>

            <button
              onClick={() => { stopCamera(); onClose(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm hover:bg-gray-50 transition-all"
            >
              Cancel Check-in
            </button>
          </div>
        )}

        {/* VERIFYING */}
        {step === "verifying" && (
          <div className="flex flex-col items-center gap-4 py-10">
            <Loader2 size={44} className="text-teal-500 animate-spin" />
            <p className="text-sm text-gray-600 font-medium">Verifying your face…</p>
            <p className="text-xs text-gray-400">Please hold still</p>
          </div>
        )}

        {/* SUCCESS */}
        {step === "success" && (
          <div className="flex flex-col items-center gap-4 py-10">
            <CheckCircle2 size={64} className="text-emerald-500" />
            <p className="text-lg font-bold text-emerald-700">Identity Verified!</p>
            <p className="text-sm text-gray-400">Submitting your attendance…</p>
          </div>
        )}

        {/* NO FACE DETECTED */}
        {step === "no_face" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <AlertTriangle size={56} className="text-amber-500" />
            <p className="text-base font-bold text-amber-700">No Face Detected</p>
            <p className="text-xs text-gray-400 text-center px-4">
              Make sure your face is well-lit and fully visible in the frame.
            </p>
            <button
              onClick={handleRetry}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <RefreshCw size={15} /> Try Again
              {attempts < MAX_ATTEMPTS && (
                <span className="text-xs opacity-80">({MAX_ATTEMPTS - attempts} left)</span>
              )}
            </button>
            <button
              onClick={() => { stopCamera(); onClose(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm"
            >
              Cancel
            </button>
          </div>
        )}

        {/* FAILED */}
        {step === "failed" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <AlertTriangle size={56} className="text-red-500" />
            <p className="text-base font-bold text-red-700">Verification Failed</p>
            <p className="text-xs text-gray-400 text-center px-4">{errorMsg}</p>

            {attempts < MAX_ATTEMPTS ? (
              <button
                onClick={handleRetry}
                className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <RefreshCw size={15} /> Retry ({MAX_ATTEMPTS - attempts} left)
              </button>
            ) : (
              <div className="w-full py-3 rounded-xl bg-red-100 text-red-700 text-sm font-semibold text-center">
                Too many failed attempts — check-in blocked
              </div>
            )}

            <button
              onClick={() => { stopCamera(); onClose(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm"
            >
              Cancel
            </button>
          </div>
        )}

        {/* NOT REGISTERED */}
        {step === "not_registered" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <Camera size={56} className="text-gray-400" />
            <p className="text-base font-bold text-gray-700">Face Not Registered</p>
            <p className="text-xs text-gray-400 text-center px-4">
              You haven't registered your face yet. You can still check in without face verification.
            </p>
            <button
              onClick={() => { stopCamera(); onVerified(true, ""); }}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm"
            >
              Continue Without Face ID
            </button>
            <button
              onClick={() => { stopCamera(); onClose(); }}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-500 text-sm"
            >
              Cancel
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
