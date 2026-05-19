import { useCallback, useState } from "react";

export interface TrustScoreBreakdown {
  gps: number;       // max 25
  wifi: number;      // max 15 ✅
  wifiPeers: number; // max 25 ✅
  mesh: number;      // max 15 ✅
  rssi: number;      // max 20 ✅
  total: number;     // max 100
}

export type FinalStatus = "TEMPORARY_PRESENT" | "FINAL_PRESENT" | "PARTIAL" | "INVALID" | "PENDING";

export interface TrustScoreResult {
  breakdown: TrustScoreBreakdown;
  initialPassed: boolean;
  finalStatus: FinalStatus;
  statusLabel: string;
  statusColor: string;
}

const WEIGHTS = {
  gps:       25,   // GPS / Geofence
  wifi:      15,   // College WiFi ✅ fixed from 20
  wifiPeers: 25,   // WiFi Peers   ✅ fixed from 20
  mesh:      15,   // Mesh Peers   ✅ fixed from 10
  rssi:      20,   // RSSI Signal  ✅ fixed from 15
} as const;

const ENTRY_THRESHOLD = 50; // flagged below 50

export function useTrustScore() {
  const [scoreResult, setScoreResult] = useState<TrustScoreResult | null>(null);

  const calculateInitialScore = useCallback(
    ({
      gpsPassed,
      wifiBssidMatch,
      deviceValid,
      meshPeerCount,
      wifiPeerCount = 0,
      averageRssi = -65,
    }: {
      gpsPassed: boolean;
      wifiBssidMatch: boolean;
      deviceValid: boolean;
      meshPeerCount: number;
      wifiPeerCount?: number;
      averageRssi?: number;
    }): TrustScoreResult => {

      // GPS — max 25
      const gps = gpsPassed ? WEIGHTS.gps : 0;

      // College WiFi — max 15
      const wifi = wifiBssidMatch ? WEIGHTS.wifi : 0;

      // WiFi Peers — max 25
      const wifiPeers = wifiPeerCount >= 3 ? WEIGHTS.wifiPeers
                      : wifiPeerCount >= 1 ? 10
                      : 0;

      // Mesh Peers — max 15
      const mesh = meshPeerCount >= 2 ? WEIGHTS.mesh
                 : meshPeerCount >= 1 ? 7
                 : 0;

      // RSSI Signal — max 20
      let rssi = 0;
      if      (averageRssi >= -50) rssi = WEIGHTS.rssi;      // Excellent → 20
      else if (averageRssi >= -60) rssi = 15;                // Good      → 15
      else if (averageRssi >= -70) rssi = 10;                // Fair      → 10
      else if (averageRssi >= -80) rssi = 5;                 // Weak      → 5
      // below -80 = 0

      const total = Math.min(
        gps + wifi + wifiPeers + mesh + rssi,
        100  // hard cap
      );

      const initialPassed = total >= ENTRY_THRESHOLD;
      const finalStatus: FinalStatus = initialPassed ? "TEMPORARY_PRESENT" : "INVALID";

      const result: TrustScoreResult = {
        breakdown: { gps, wifi, wifiPeers, mesh, rssi, total },
        initialPassed,
        finalStatus,
        statusLabel: initialPassed ? "Temporary Present" : "Invalid",
        statusColor: initialPassed ? "text-primary" : "text-destructive",
      };

      setScoreResult(result);
      return result;
    },
    []
  );

  const calculateFinalScore = useCallback(
    ({
      gpsValidPercent,
      heartbeatActivePercent,
      wifiMatchPercent,
      initialScore,
    }: {
      gpsValidPercent: number;
      heartbeatActivePercent: number;
      wifiMatchPercent: number;
      initialScore: TrustScoreBreakdown;
    }): TrustScoreResult => {

      const gpsOk  = gpsValidPercent >= 80;
      const wifiOk = wifiMatchPercent >= 70;

      let finalStatus: FinalStatus = "INVALID";
      let statusLabel = "Invalid";
      let statusColor = "text-destructive";

      if (initialScore.total >= ENTRY_THRESHOLD && gpsOk && wifiOk) {
        finalStatus = "FINAL_PRESENT";
        statusLabel = "Final Present";
        statusColor = "text-success";
      } else if (initialScore.total >= ENTRY_THRESHOLD) {
        finalStatus = "PARTIAL";
        statusLabel = "Partial";
        statusColor = "text-accent";
      }

      const total = Math.min(
        initialScore.gps + initialScore.wifi + initialScore.wifiPeers +
        initialScore.mesh + initialScore.rssi,
        100
      );

      const result: TrustScoreResult = {
        breakdown: { ...initialScore, total },
        initialPassed: initialScore.total >= ENTRY_THRESHOLD,
        finalStatus,
        statusLabel,
        statusColor,
      };

      setScoreResult(result);
      return result;
    },
    []
  );

  return {
    scoreResult,
    calculateInitialScore,
    calculateFinalScore,
    WEIGHTS,
    ENTRY_THRESHOLD,
  };
}