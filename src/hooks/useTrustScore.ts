// src/hooks/useTrustScore.ts
//
// Submits collected signals to POST /trust/calculate and returns the full
// Neural Trust Core response (server-authoritative score, level, explanation,
// per-signal breakdown).
//
// Also exposes calculateInitialScore() — a pure client-side pre-calculation
// used to give the student instant UI feedback before the server responds.
// The server always wins; the client score is only for optimistic rendering.

import { useState, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import type { CollectedSignals } from "./useSignalCollection";

// ── Types ──────────────────────────────────────────────────────────────────

export interface TrustBreakdown {
  total:     number;
  gps:       number;   // Spatial Anchor   (0-27)
  wifi:      number;   // Network Link     (0-20)
  wifiPeers: number;   // Signal Ghosts    (0-15)
  mesh:      number;   // Mesh Pulse       (0-15)
  rssi:      number;   // Signal Purity    (0-10)
  face:      number;   // Biometric Ghost  (0-8)
  pattern:   number;   // Pattern Shadow   (0-5)
}

export interface TrustScoreResult {
  totalScore:          number;
  trustLevel:          string;   // "PURE_SIGNAL" | "STABLE_LINK" | "FLUCTUATING_ENTITY" | "GHOST_WARNING" | "ANOMALY_DETECTED"
  trustLevelName:      string;   // "Pure Signal" | "Stable Link" | …
  color:               string;   // "green" | "cyan" | "yellow" | "red" | "deep_red"
  explanation:         string;
  // per-signal
  spatialAnchorScore:  number;
  networkLinkScore:    number;
  signalGhostsScore:   number;
  meshPulseScore:      number;
  signalPurityScore:   number;
  biometricGhostScore: number;
  patternShadowScore:  number;
  // tamper
  scoreManipulated:    boolean;
  clientScore:         number;
  serverScore:         number;
  // convenience breakdown shaped for NeuralCheckIn / TrustBreakdownPanel
  breakdown:           TrustBreakdown;
}

export interface InitialScoreOptions {
  gpsPassed:      boolean;
  wifiBssidMatch: boolean;
  deviceValid:    boolean;
  meshPeerCount:  number;
  wifiPeerCount:  number;
  averageRssi:    number;
}

export interface UseTrustScoreReturn {
  result:               TrustScoreResult | null;
  isCalculating:        boolean;
  error:                string | null;
  /** Submit signals to the server and await authoritative score */
  calculate:            (
    signals: CollectedSignals,
    sessionId: number,
    studentId: number,
    sessionLat?: number,
    sessionLon?: number,
    radiusMeters?: number,
    sessionWifiBssid?: string,
    token?: string | null,
  ) => Promise<TrustScoreResult | null>;
  /** Pure client-side estimate for instant UI feedback (no network call) */
  calculateInitialScore: (opts: InitialScoreOptions) => { breakdown: TrustBreakdown };
  reset:                () => void;
}

// ── Pure client-side scoring (must stay in sync with TrustScoringService) ──
//
// IMPORTANT: These functions mirror the server-side scoring in
// TrustScoringService.java. If the server weights change, update here too.
// Mismatches cause false SCORE_MANIPULATION flags on the server.

function clientCalcSpatial(gpsPassed: boolean): number {
  // FIX (Bug #5): was returning 27 for any inside=true, but server uses
  // 3 distance tiers (27 / 20 / 13). We don't have distanceMeters here,
  // so use the middle tier (20) as a safe conservative estimate.
  // This prevents false SCORE_MANIPULATION when student is not in core zone.
  return gpsPassed ? 20 : 0;
}

function clientCalcNetwork(wifiBssidMatch: boolean): number {
  // FIX: was 15 — server awards 20 for WiFi-only tier (no BSSID check needed).
  // Browser can never read BSSID, so wifiBssidMatch here just means isOnWifi.
  // Server scores 20 for isOnWifi=true. Aligned.
  return wifiBssidMatch ? 20 : 0;
}

function clientCalcGhosts(wifiPeers: number): number {
  if (wifiPeers >= 6) return 15;
  if (wifiPeers >= 4) return 12;
  if (wifiPeers >= 2) return 9;
  if (wifiPeers === 1) return 6;
  return 0;
}

function clientCalcMesh(meshPeers: number): number {
  if (meshPeers >= 4) return 15;
  if (meshPeers >= 3) return 12;
  if (meshPeers >= 2) return 9;
  if (meshPeers === 1) return 6;
  return 0;
}

function clientCalcPurity(rssi: number): number {
  // FIX (Bug #4): thresholds now match useSignalCollection.ts exactly.
  // Old thresholds were -45/-60/-70/-80/-90 which caused client estimate
  // to differ from the displayed score → false SCORE_MANIPULATION flags.
  if (rssi >= -50) return 10;
  if (rssi >= -60) return 9;
  if (rssi >= -67) return 8;
  if (rssi >= -72) return 6;
  if (rssi >= -80) return 4;
  if (rssi >= -90) return 2;
  return 0;
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useTrustScore(): UseTrustScoreReturn {
  const [result,        setResult]        = useState<TrustScoreResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error,         setError]         = useState<string | null>(null);

  // ── Client-side instant estimate ──────────────────────────────────────────

  const calculateInitialScore = useCallback(
    (opts: InitialScoreOptions): { breakdown: TrustBreakdown } => {
      const gps       = clientCalcSpatial(opts.gpsPassed);
      const wifi      = clientCalcNetwork(opts.wifiBssidMatch);
      const wifiPeers = clientCalcGhosts(opts.wifiPeerCount);
      const mesh      = clientCalcMesh(opts.meshPeerCount);
      const rssi      = clientCalcPurity(opts.averageRssi);
      const face      = 0; // unknown until liveness completes
      const pattern   = opts.deviceValid ? 5 : 3;
      const total     = Math.min(100, gps + wifi + wifiPeers + mesh + rssi + face + pattern);

      return {
        breakdown: { total, gps, wifi, wifiPeers, mesh, rssi, face, pattern },
      };
    },
    []
  );

  // ── Server calculation ─────────────────────────────────────────────────────

  const calculate = useCallback(
    async (
      signals: CollectedSignals,
      sessionId: number,
      studentId: number,
      sessionLat?: number,
      sessionLon?: number,
      radiusMeters = 100,
      sessionWifiBssid?: string,
      token?: string | null,
    ): Promise<TrustScoreResult | null> => {
      setIsCalculating(true);
      setError(null);

      // Client score for tamper detection (server compares this)
      const clientEst = calculateInitialScore({
        gpsPassed:      signals.insideGeofence,
        wifiBssidMatch: signals.onWifi,
        deviceValid:    true,
        meshPeerCount:  signals.meshPeers,
        wifiPeerCount:  signals.wifiPeers,
        averageRssi:    signals.averageRssi,
      });

      const body = {
        studentId,
        sessionId,
        // Spatial Anchor
        insideGeofence:   signals.insideGeofence,
        latitude:         signals.latitude,
        longitude:        signals.longitude,
        sessionLatitude:  sessionLat,
        sessionLongitude: sessionLon,
        radiusMeters,
        // Network Link
        onWifi:           signals.onWifi,
        networkType:      signals.networkType,
        sessionWifiBssid: sessionWifiBssid ?? null,
        // Peers
        wifiPeers:        signals.wifiPeers,
        meshPeers:        signals.meshPeers,
        // RSSI
        averageRssi:      signals.averageRssi,
        // Liveness
        livenessVerified:  signals.livenessVerified,
        livenessChallenge: signals.livenessChallenge,
        // Client score for tamper detection
        clientTrustScore: clientEst.breakdown.total,
      };

      try {
        const res = await fetch(`${getApiBase()}/trust/calculate`, {
          method:  "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error ?? `HTTP ${res.status}`);
        }

        const data = await res.json();

        // Shape into a flat, convenient result object
        const shaped: TrustScoreResult = {
          totalScore:          data.totalScore          ?? 0,
          trustLevel:          data.trustLevel          ?? "ANOMALY_DETECTED",
          trustLevelName:      data.trustLevelName      ?? "Anomaly Detected",
          color:               data.color               ?? "deep_red",
          explanation:         data.explanation         ?? "",
          spatialAnchorScore:  data.spatialAnchorScore  ?? 0,
          networkLinkScore:    data.networkLinkScore    ?? 0,
          signalGhostsScore:   data.signalGhostsScore   ?? 0,
          meshPulseScore:      data.meshPulseScore      ?? 0,
          signalPurityScore:   data.signalPurityScore   ?? 0,
          biometricGhostScore: data.biometricGhostScore ?? 0,
          patternShadowScore:  data.patternShadowScore  ?? 0,
          scoreManipulated:    data.scoreManipulated    ?? false,
          clientScore:         data.clientScore         ?? clientEst.breakdown.total,
          serverScore:         data.serverScore         ?? data.totalScore ?? 0,
          breakdown: {
            total:     data.totalScore          ?? 0,
            gps:       data.spatialAnchorScore  ?? 0,
            wifi:      data.networkLinkScore    ?? 0,
            wifiPeers: data.signalGhostsScore   ?? 0,
            mesh:      data.meshPulseScore      ?? 0,
            rssi:      data.signalPurityScore   ?? 0,
            face:      data.biometricGhostScore ?? 0,
            pattern:   data.patternShadowScore  ?? 0,
          },
        };

        setResult(shaped);
        return shaped;

      } catch (err: any) {
        const msg = err?.message ?? "Trust score calculation failed";
        setError(msg);
        console.error("useTrustScore:", msg);

        // Fall back to client estimate so UI doesn't break
        const fallback: TrustScoreResult = {
          totalScore:          clientEst.breakdown.total,
          trustLevel:          clientEst.breakdown.total >= 80 ? "STABLE_LINK" : "FLUCTUATING_ENTITY",
          trustLevelName:      clientEst.breakdown.total >= 80 ? "Stable Link" : "Fluctuating Entity",
          color:               clientEst.breakdown.total >= 80 ? "cyan" : "yellow",
          explanation:         "Server unreachable — using offline estimate.",
          spatialAnchorScore:  clientEst.breakdown.gps,
          networkLinkScore:    clientEst.breakdown.wifi,
          signalGhostsScore:   clientEst.breakdown.wifiPeers,
          meshPulseScore:      clientEst.breakdown.mesh,
          signalPurityScore:   clientEst.breakdown.rssi,
          biometricGhostScore: clientEst.breakdown.face,
          patternShadowScore:  clientEst.breakdown.pattern,
          scoreManipulated:    false,
          clientScore:         clientEst.breakdown.total,
          serverScore:         clientEst.breakdown.total,
          breakdown:           clientEst.breakdown,
        };
        setResult(fallback);
        return fallback;
      } finally {
        setIsCalculating(false);
      }
    },
    [calculateInitialScore]
  );

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsCalculating(false);
  }, []);

  return { result, isCalculating, error, calculate, calculateInitialScore, reset };
}