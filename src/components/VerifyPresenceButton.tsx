// src/components/VerifyPresenceButton.tsx
import { useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { ShieldCheck, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
import VerificationDashboard from "@/components/VerificationDashboard";

interface ActiveSession {
  verificationSessionId: number;
  expiresAt:             string;
  timeoutSeconds:        number;
}

interface Props {
  /** The currently active attendance session id */
  attendanceSessionId: number;
  teacherId:           number;
  teacherName:         string;
  batch:               string;
  subject:             string;
  /** How many students are marked present in this session */
  totalStudents:       number;
  /** Timeout in seconds — defaults to 60 */
  timeoutSeconds?:     number;
}

/**
 * Drop this button anywhere in TeacherDashboard where there is an active session.
 * It handles the full lifecycle:
 *   1. Start verification → POST /verification/start
 *   2. Open VerificationDashboard overlay with live WebSocket updates
 *   3. Dismiss dashboard when teacher is done
 */
export default function VerifyPresenceButton({
  attendanceSessionId,
  teacherId,
  teacherName,
  batch,
  subject,
  totalStudents,
  timeoutSeconds = 60,
}: Props) {
  const [loading,        setLoading]        = useState(false);
  const [activeSession,  setActiveSession]  = useState<ActiveSession | null>(null);
  const [showDashboard,  setShowDashboard]  = useState(false);

  const handleStart = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/verification/start", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          attendanceSessionId,
          teacherId,
          teacherName,
          batch,
          subject,
          timeoutSeconds,
        }),
      });

      setActiveSession({
        verificationSessionId: res.id,
        expiresAt:             res.expiresAt,
        timeoutSeconds,
      });
      setShowDashboard(true);
      toast.success("Verification started — students have been notified.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to start verification.");
    } finally {
      setLoading(false);
    }
  }, [attendanceSessionId, teacherId, teacherName, batch, subject, timeoutSeconds]);

  const handleDismiss = useCallback(() => {
    setShowDashboard(false);
    setActiveSession(null);
  }, []);

  return (
    <>
      <button
        onClick={handleStart}
        disabled={loading || showDashboard}
        className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm active:scale-[0.98]"
      >
        {loading
          ? <><Loader2 size={15} className="animate-spin" /> Starting…</>
          : <><ShieldCheck size={15} /> Verify Presence</>}
      </button>

      <AnimatePresence>
        {showDashboard && activeSession && (
          <VerificationDashboard
            verificationSessionId={activeSession.verificationSessionId}
            teacherId={teacherId}
            attendanceSessionId={attendanceSessionId}
            batch={batch}
            subject={subject}
            timeoutSeconds={activeSession.timeoutSeconds}
            expiresAt={activeSession.expiresAt}
            totalStudents={totalStudents}
            onClose={handleDismiss}
          />
        )}
      </AnimatePresence>
    </>
  );
}