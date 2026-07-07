// src/hooks/useStudentVerification.ts
import { useState, useCallback } from "react";
import {
  useVerificationSocket,
  VerificationStartPayload,
} from "@/hooks/useVerificationSocket";

/**
 * Plug this hook into StudentDashboard.
 * It listens for VERIFICATION_START and VERIFICATION_CLOSED events
 * and exposes the current active verification for rendering VerificationPopup.
 *
 * Usage:
 *   const { activeVerification, dismiss } = useStudentVerification({ studentId, batch });
 *   {activeVerification && <VerificationPopup {...activeVerification} onDone={dismiss} />}
 */
export interface ActiveVerification {
  verificationSessionId: number;
  timeoutSeconds:        number;
  expiresAt:             string;
  subject:               string;
  teacherName:           string;
}

interface Options {
  studentId: number;
  batch:     string;
}

export function useStudentVerification({ studentId, batch }: Options) {
  const [activeVerification, setActiveVerification] =
    useState<ActiveVerification | null>(null);

  const handleMessage = useCallback((payload: any) => {
    if (payload.type === "VERIFICATION_START") {
      const p = payload as VerificationStartPayload;
      setActiveVerification({
        verificationSessionId: p.verificationSessionId,
        timeoutSeconds:        p.timeoutSeconds,
        expiresAt:             p.expiresAt,
        subject:               p.subject,
        teacherName:           p.teacherName,
      });
    }

    if (payload.type === "VERIFICATION_CLOSED") {
      // Backend closed the session (timeout or teacher manually ended it)
      // Keep the popup open so the student sees the expired/result state —
      // it will call dismiss() on its own after showing the result.
    }
  }, []);

  useVerificationSocket({
    role:      "student",
    id:        studentId,
    batch,
    onMessage: handleMessage,
  });

  const dismiss = useCallback(() => {
    setActiveVerification(null);
  }, []);

  return { activeVerification, dismiss };
}