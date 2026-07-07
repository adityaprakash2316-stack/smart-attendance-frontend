// src/hooks/useVerificationSocket.ts
import { useEffect, useRef, useCallback } from "react";
import { getApiBase } from "@/lib/api";

export type VerificationMessageType =
  | "VERIFICATION_START"
  | "VERIFICATION_UPDATE"
  | "VERIFICATION_CLOSED";

export interface VerificationStartPayload {
  type:                  "VERIFICATION_START";
  verificationSessionId: number;
  timeoutSeconds:        number;
  subject:               string;
  teacherName:           string;
  expiresAt:             string;
}

export interface VerificationUpdatePayload {
  type:                  "VERIFICATION_UPDATE";
  verificationSessionId: number;
  studentId:             number;
  studentName:           string;
  status:                "VERIFIED" | "FAILED";
  verifiedCount:         number;
  totalCount:            number;
}

export interface VerificationClosedPayload {
  type:                  "VERIFICATION_CLOSED";
  verificationSessionId: number;
  summary?: {
    verified:  number;
    failed:    number;
    timedOut:  number;
  };
}

export type VerificationPayload =
  | VerificationStartPayload
  | VerificationUpdatePayload
  | VerificationClosedPayload;

interface UseVerificationSocketOptions {
  role:    "teacher" | "student";
  id:      number;           // teacherId or studentId
  batch?:  string;           // required for students
  onMessage: (payload: VerificationPayload) => void;
}

/**
 * Connects to ws://<host>/ws/verification with role/id/batch params.
 * Automatically reconnects if the connection drops.
 * Returns a `disconnect` function to cleanly close on unmount.
 */
export function useVerificationSocket({
  role,
  id,
  batch,
  onMessage,
}: UseVerificationSocketOptions) {
  const wsRef        = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);

  // Keep onMessage ref fresh without re-running the effect
  useEffect(() => { onMessageRef.current = onMessage; }, [onMessage]);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;

    // Convert http(s) base to ws(s)
    const base    = getApiBase().replace(/^http/, "ws");
    const params  = new URLSearchParams({ role, id: String(id) });
    if (role === "student" && batch) params.set("batch", batch);
    const url = `${base}/ws/verification?${params.toString()}`;

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("[VerificationSocket] connected");
      // Clear any pending reconnect timer
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as VerificationPayload;
        onMessageRef.current(payload);
      } catch {
        console.warn("[VerificationSocket] unparseable message:", event.data);
      }
    };

    ws.onclose = () => {
      if (!unmountedRef.current) {
        // Reconnect after 3 seconds
        reconnectRef.current = setTimeout(connect, 3000);
      }
    };

    ws.onerror = (err) => {
      console.error("[VerificationSocket] error:", err);
      ws.close();
    };
  }, [role, id, batch]);

  useEffect(() => {
    unmountedRef.current = false;
    connect();
    return () => {
      unmountedRef.current = true;
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const disconnect = useCallback(() => {
    unmountedRef.current = true;
    if (reconnectRef.current) clearTimeout(reconnectRef.current);
    wsRef.current?.close();
  }, []);

  return { disconnect };
}