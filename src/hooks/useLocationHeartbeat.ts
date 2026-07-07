// src/hooks/useLocationHeartbeat.ts
//
// Sends a GPS heartbeat to POST /location/heartbeat every 60 s
// while the student is in an active session (sessionStatus === "temporary").
//
// Handles:
//   • GPS disabled / permission denied  → sends gpsDisabled: true
//   • Tab backgrounded                  → continues via Page Visibility API
//   • Session ends / component unmount  → stops automatically
//   • Backend responds with status      → exposes last heartbeat response

import { useState, useEffect, useRef, useCallback } from "react";
import { getApiBase } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────

export type HeartbeatStatus =
  | "idle"       // not started
  | "active"     // inside geofence, all good
  | "out"        // outside geofence but within grace window
  | "gps_off"    // GPS disabled on device
  | "flagged"    // backend flagged this student
  | "error";     // network / server error

export interface HeartbeatResponse {
  id:              number;
  status:          string;   // "ACTIVE" | "OUT" | "GPS_OFF" | "FLAGGED"
  distanceMeters:  number | null;
  insideGeofence:  boolean;
  pingedAt:        string;
}

export interface UseLocationHeartbeatOptions {
  sessionId:      number | null;
  studentId:      number;
  /** Only send pings when this is true */
  active:         boolean;
  token?:         string | null;
  /** Interval in ms — default 60 000 (60 s) */
  intervalMs?:    number;
  /** Called when backend marks student GEO_ABSENT */
  onFlagged?:     (distanceMeters: number | null, reason: string) => void;
}

export interface UseLocationHeartbeatReturn {
  status:          HeartbeatStatus;
  lastResponse:    HeartbeatResponse | null;
  distanceMeters:  number | null;
  insideGeofence:  boolean;
  pingCount:       number;
  lastError:       string | null;
  /** Force an immediate ping (e.g. on check-in) */
  pingNow:         () => Promise<void>;
}

// ══════════════════════════════════════════════════════════════════════════
// Hook
// ══════════════════════════════════════════════════════════════════════════

export function useLocationHeartbeat({
  sessionId,
  studentId,
  active,
  token,
  intervalMs = 60_000,
  onFlagged,
}: UseLocationHeartbeatOptions): UseLocationHeartbeatReturn {

  const [status,         setStatus]         = useState<HeartbeatStatus>("idle");
  const [lastResponse,   setLastResponse]   = useState<HeartbeatResponse | null>(null);
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [insideGeofence, setInsideGeofence] = useState<boolean>(true);
  const [pingCount,      setPingCount]      = useState(0);
  const [lastError,      setLastError]      = useState<string | null>(null);

  const intervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const isSending    = useRef(false);

  // ── Core ping function ────────────────────────────────────────────────────

  const pingNow = useCallback(async () => {
    if (!sessionId || !studentId || isSending.current) return;
    isSending.current = true;

    let latitude:    number | null = null;
    let longitude:   number | null = null;
    let accuracy:    number | null = null;
    let gpsDisabled                = false;

    // Get current position
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout:            8_000,
          maximumAge:         30_000,
        });
      });
      latitude  = pos.coords.latitude;
      longitude = pos.coords.longitude;
      accuracy  = pos.coords.accuracy;
    } catch (geoErr: any) {
      // Permission denied or GPS off
      gpsDisabled = true;
      setStatus("gps_off");
    }

    try {
      const body: Record<string, unknown> = {
        sessionId,
        studentId,
        gpsDisabled,
      };
      if (latitude  !== null) body.latitude       = latitude;
      if (longitude !== null) body.longitude      = longitude;
      if (accuracy  !== null) body.accuracyMeters = accuracy;

      const res = await fetch(`${getApiBase()}/location/heartbeat`, {
        method:  "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const data: HeartbeatResponse = await res.json();
      setLastResponse(data);
      setLastError(null);
      setPingCount(c => c + 1);

      const serverStatus = (data.status ?? "").toUpperCase();
      setDistanceMeters(data.distanceMeters ?? null);
      setInsideGeofence(data.insideGeofence ?? true);

      if (serverStatus === "ACTIVE") {
        setStatus("active");
      } else if (serverStatus === "OUT") {
        setStatus("out");
      } else if (serverStatus === "GPS_OFF") {
        setStatus("gps_off");
      } else if (serverStatus === "FLAGGED" || serverStatus === "GEO_ABSENT") {
        setStatus("flagged");
        onFlagged?.(data.distanceMeters ?? null, serverStatus);
      }

    } catch (err: any) {
      setLastError(err?.message ?? "Heartbeat failed");
      setStatus("error");
    } finally {
      isSending.current = false;
    }
  }, [sessionId, studentId, token, onFlagged]);

  // ── Start / stop interval ─────────────────────────────────────────────────

  useEffect(() => {
    if (!active || !sessionId) {
      // Stop
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      if (!active) setStatus("idle");
      return;
    }

    // Immediate first ping on activation
    pingNow();

    intervalRef.current = setInterval(pingNow, intervalMs);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [active, sessionId, intervalMs, pingNow]);

  // ── Page visibility — keep pinging when tab is visible again ─────────────

  useEffect(() => {
    if (!active || !sessionId) return;

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        pingNow(); // catch up immediately after tab becomes active
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [active, sessionId, pingNow]);

  return {
    status,
    lastResponse,
    distanceMeters,
    insideGeofence,
    pingCount,
    lastError,
    pingNow,
  };
}