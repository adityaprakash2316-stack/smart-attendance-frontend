import { useEffect, useRef, useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { generateDeviceFingerprint } from "@/lib/device-fingerprint";

interface HeartbeatConfig {
  sessionId: string;
  studentId: string;
  studentName: string;
  intervalMs?: number;
  sessionWifiBssid?: string;
}

interface HeartbeatState {
  isActive: boolean;
  lastSent: Date | null;
  consecutiveFailures: number;
  status: "ACTIVE" | "SUSPICIOUS" | "INACTIVE" | "IDLE";
  totalSent: number;
}

export function useHeartbeat() {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [state, setState] = useState<HeartbeatState>({
    isActive: false,
    lastSent: null,
    consecutiveFailures: 0,
    status: "IDLE",
    totalSent: 0,
  });

  const sendHeartbeat = useCallback(async (config: HeartbeatConfig) => {
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 5000,
        });
      });

      const fingerprint = await generateDeviceFingerprint();

      const conn = (navigator as any).connection;
      const networkType = conn?.type || conn?.effectiveType || "unknown";

      const { error } = await supabase.from("heartbeats").insert({
        session_id: config.sessionId,
        student_id: config.studentId,
        student_name: config.studentName,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        network_type: networkType,
        device_fingerprint: fingerprint,
        status: "ACTIVE",
      });

      if (error) throw error;

      setState((prev) => ({
        ...prev,
        lastSent: new Date(),
        consecutiveFailures: 0,
        status: "ACTIVE",
        totalSent: prev.totalSent + 1,
      }));
    } catch {
      setState((prev) => {
        const failures = prev.consecutiveFailures + 1;
        return {
          ...prev,
          consecutiveFailures: failures,
          status: failures >= 3 ? "SUSPICIOUS" : prev.status,
        };
      });
    }
  }, []);

  const startHeartbeat = useCallback(
    (config: HeartbeatConfig) => {
      if (intervalRef.current) return;

      const ms = config.intervalMs || 10000;
      setState((prev) => ({ ...prev, isActive: true, status: "ACTIVE", totalSent: 0 }));

      sendHeartbeat(config);
      intervalRef.current = setInterval(() => sendHeartbeat(config), ms);
    },
    [sendHeartbeat]
  );

  const stopHeartbeat = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setState((prev) => ({ ...prev, isActive: false, status: "IDLE" }));
  }, []);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return { state, startHeartbeat, stopHeartbeat };
}
