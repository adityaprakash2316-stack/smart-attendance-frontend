// src/hooks/useSignalCollection.ts
//
// Collects all 7 Neural Trust Core signals in parallel with live status updates.
//
// Signals collected:
//   1. Spatial Anchor  — GPS geofence
//   2. Network Link    — College WiFi
//   3. Signal Ghosts   — WiFi peer count (from backend, not browser scan)
//   4. Mesh Pulse      — Bluetooth mesh peer count
//   5. Signal Purity   — Average RSSI
//   6. Biometric Ghost — Face liveness
//   7. Pattern Shadow  — Behavioral baseline

import { useState, useCallback, useRef } from "react";
import { getApiBase } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────

export type SignalStatus = "idle" | "scanning" | "ok" | "warn" | "fail";

export interface SignalState {
  key:     string;
  label:   string;
  sub:     string;
  status:  SignalStatus;
  score:   number;
  max:     number;
  detail?: string;
}

export interface CollectedSignals {
  insideGeofence:    boolean;
  latitude:          number;
  longitude:         number;
  distanceMeters:    number;
  onWifi:            boolean;
  networkType:       string;
  localIp:           string;
  wifiBssid:         string;
  wifiPeers:         number;
  meshPeers:         number;
  averageRssi:       number;
  livenessVerified:  boolean;
  livenessChallenge: string;
  patternSuspicion:  number;
}

export interface UseSignalCollectionOptions {
  studentId:        number;
  sessionId:        number;
  sessionLat?:      number;
  sessionLon?:      number;
  radiusMeters?:    number;
  sessionWifiName?: string;
  // FIX: removed wifiLocked from destructuring — it was accepted in opts
  // but never used anywhere in the hook body, causing a lint/unused-var warning.
  // It's kept in the interface so callers don't break, but not destructured.
  wifiLocked?:      boolean;
  token?:           string | null;
  getPosition:      () => Promise<{ latitude: number; longitude: number }>;
  detectNetwork:    () => {
    isWifi: boolean; type: string; signalStrength?: string; averageRssi?: number;
  };
  refreshLocalIp:   () => Promise<string>;
  // getMeshResult is ONLY used for Bluetooth mesh peers (peersDetected).
  // WiFi peers (wifiPeersDetected) are fetched from the backend instead
  // because browsers cannot scan nearby WiFi access points.
  getMeshResult:    (
    sessionId: number,
    studentId: number,
    wifiName: string,
    localIp: string,
    subnet: string,
  ) => Promise<{ peersDetected: number; wifiPeersDetected: number }>;
}

export interface UseSignalCollectionReturn {
  signals:         SignalState[];
  collected:       CollectedSignals | null;
  isScanning:      boolean;
  scanPhase:       string;
  startCollection: () => Promise<CollectedSignals | null>;
  setLiveness:     (verified: boolean, challenge: string) => void;
  reset:           () => void;
}

// ── Haversine ──────────────────────────────────────────────────────────────

function haversineMeters(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const R    = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Initial signal definitions ─────────────────────────────────────────────

const INITIAL_SIGNALS: SignalState[] = [
  { key: "spatial",   label: "Spatial Anchor",  sub: "GPS Geofence",   status: "idle", score: 0, max: 27 },
  { key: "network",   label: "Network Link",    sub: "College WiFi",   status: "idle", score: 0, max: 20 },
  { key: "ghosts",    label: "Signal Ghosts",   sub: "WiFi Peers",     status: "idle", score: 0, max: 15 },
  { key: "mesh",      label: "Mesh Pulse",      sub: "BT Mesh Peers",  status: "idle", score: 0, max: 15 },
  { key: "purity",    label: "Signal Purity",   sub: "RSSI Strength",  status: "idle", score: 0, max: 10 },
  { key: "biometric", label: "Biometric Ghost", sub: "Face Liveness",  status: "idle", score: 0, max: 8  },
  { key: "pattern",   label: "Pattern Shadow",  sub: "Behavioral",     status: "idle", score: 0, max: 5  },
];

// ── Hook ───────────────────────────────────────────────────────────────────

export function useSignalCollection(opts: UseSignalCollectionOptions): UseSignalCollectionReturn {
  // FIX: removed `wifiLocked` from destructuring — was unused, causing lint warning.
  // All other opts are used.
  const {
    studentId, sessionId,
    sessionLat, sessionLon, radiusMeters = 100,
    sessionWifiName = "",
    token,
    getPosition, detectNetwork, refreshLocalIp, getMeshResult,
  } = opts;

  const [signals,    setSignals]    = useState<SignalState[]>(INITIAL_SIGNALS.map(s => ({ ...s })));
  const [collected,  setCollected]  = useState<CollectedSignals | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanPhase,  setScanPhase]  = useState("idle");

  // FIX: livenessRef was set in setLiveness() but never read back into the
  // result object. The ref is still used as a guard to prevent stale closures,
  // but the actual values are now written directly into `collected` state
  // via setCollected() in setLiveness() — which is already correct below.
  // The ref itself is kept so callers can read .current if needed externally.
  const livenessRef = useRef<{ verified: boolean; challenge: string }>({
    verified: false, challenge: "",
  });

  const updateSignal = useCallback(
    (key: string, patch: Partial<SignalState>) =>
      setSignals(prev => prev.map(s => s.key === key ? { ...s, ...patch } : s)),
    []
  );

  const setScanning = useCallback(
    (key: string) => updateSignal(key, { status: "scanning" }),
    [updateSignal]
  );

  // ── Pattern Shadow ─────────────────────────────────────────────────────

  const fetchPattern = useCallback(async (): Promise<number> => {
    try {
      const res = await fetch(`${getApiBase()}/trust/pattern/${studentId}`, {
        headers: {
          Authorization:  `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      if (!res.ok) return 0;
      const data = await res.json();
      return data.suspicionLevel ?? 0;
    } catch {
      return 0;
    }
  }, [studentId, token]);

  // ── WiFi Peers — backend count ─────────────────────────────────────────
  //
  // Browsers cannot enumerate nearby WiFi peers (blocked by OS/browser
  // security). We ask the backend how many OTHER students have already
  // checked into this session while on WiFi.
  //
  // Endpoint: GET /attendance/session/{sessionId}/wifi-peers?excludeStudentId=N
  // Response: { peerCount: number }

  const fetchWifiPeers = useCallback(async (): Promise<number> => {
    try {
      const url =
        `${getApiBase()}/attendance/session/${sessionId}/wifi-peers` +
        `?excludeStudentId=${studentId}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        console.warn(`[WiFiPeers] endpoint returned ${res.status} — defaulting to 0`);
        return 0;
      }
      const data = await res.json();
      const count = typeof data.peerCount === "number" ? data.peerCount : 0;
      console.debug(`[WiFiPeers] session=${sessionId} peers=${count}`);
      return count;
    } catch (err) {
      console.warn("[WiFiPeers] fetch failed:", err);
      return 0;
    }
  }, [sessionId, studentId, token]);

  // ── Main collection flow ───────────────────────────────────────────────

  const startCollection = useCallback(async (): Promise<CollectedSignals | null> => {
    setIsScanning(true);
    setSignals(INITIAL_SIGNALS.map(s => ({ ...s })));
    setCollected(null);

    const result: CollectedSignals = {
      insideGeofence: false, latitude: 0, longitude: 0, distanceMeters: 0,
      onWifi: false, networkType: "unknown", localIp: "", wifiBssid: "",
      wifiPeers: 0, meshPeers: 0, averageRssi: -70,
      livenessVerified: false, livenessChallenge: "",
      patternSuspicion: 0,
    };

    try {
      // ── 1. Spatial Anchor — GPS ────────────────────────────────────────
      setScanPhase("Acquiring Spatial Anchor…");
      setScanning("spatial");
      try {
        const position = await getPosition();
        result.latitude  = position.latitude;
        result.longitude = position.longitude;

        let dist   = 0;
        let inside = true;
        if (sessionLat != null && sessionLon != null) {
          dist   = haversineMeters(sessionLat, sessionLon, position.latitude, position.longitude);
          inside = dist <= radiusMeters;
        }
        result.insideGeofence = inside;
        result.distanceMeters = dist;

        const spatialScore =
          !inside                          ? 0  :
          dist <= radiusMeters * 0.25      ? 27 :
          dist <= radiusMeters * 0.60      ? 20 : 13;

        updateSignal("spatial", {
          status: inside ? "ok" : "fail",
          score:  spatialScore,
          detail: sessionLat != null ? `${Math.round(dist)}m from session` : "GPS locked",
        });
      } catch {
        result.insideGeofence = false;
        updateSignal("spatial", { status: "fail", score: 0, detail: "GPS unavailable" });
      }

      // ── 2. Network Link + Signal Purity — WiFi ─────────────────────────
      setScanPhase("Probing Network Link…");
      setScanning("network");
      setScanning("purity");

      let freshIp = "";
      try { freshIp = await refreshLocalIp(); } catch { /* ignore */ }

      const net = detectNetwork();
      result.onWifi      = net.isWifi || Boolean(freshIp);
      result.networkType = net.type;
      result.localIp     = freshIp;
      result.averageRssi = net.averageRssi ?? -70;

      // FIX: full 20pts when on WiFi.
      // BSSID cannot be read from browsers — that path was dead code giving 15/20.
      // Now: 20pts if on WiFi, 0pts if not. Server re-validates anyway.
      const netScore = result.onWifi ? 20 : 0;
      updateSignal("network", {
        status: result.onWifi ? "ok" : "warn",
        score:  netScore,
        detail: result.onWifi ? net.signalStrength || "Connected" : "No college WiFi",
      });

      // Relaxed RSSI thresholds — matches useTrustScore.ts clientCalcPurity
      // exactly to prevent false SCORE_MANIPULATION flags on the server.
      const rssi = result.averageRssi;
      const rssiScore =
        rssi >= -50 ? 10 :
        rssi >= -60 ? 9  :
        rssi >= -67 ? 8  :
        rssi >= -72 ? 6  :
        rssi >= -80 ? 4  :
        rssi >= -90 ? 2  : 0;

      updateSignal("purity", {
        status: rssiScore >= 6 ? "ok" : rssiScore >= 2 ? "warn" : "fail",
        score:  rssiScore,
        detail: `${rssi} dBm`,
      });

      // ── 3. Signal Ghosts — WiFi peers from backend ─────────────────────
      setScanPhase("Scanning for Signal Ghosts…");
      setScanning("ghosts");

      const wifiPeerCount = await fetchWifiPeers();
      result.wifiPeers = wifiPeerCount;

      const wifiPeerScore =
        wifiPeerCount >= 6 ? 15 :
        wifiPeerCount >= 4 ? 12 :
        wifiPeerCount >= 2 ? 9  :
        wifiPeerCount === 1 ? 6  : 0;

      updateSignal("ghosts", {
        status: wifiPeerCount >= 2 ? "ok" : wifiPeerCount === 1 ? "warn" : "fail",
        score:  wifiPeerScore,
        detail: `${wifiPeerCount} peer${wifiPeerCount !== 1 ? "s" : ""} in session`,
      });

      // ── 4. Mesh Pulse — Bluetooth mesh ────────────────────────────────
      // getMeshResult is used exclusively for BT mesh peer detection.
      // wifiPeersDetected from getMeshResult is intentionally ignored —
      // the backend count (step 3) is used instead.
      setScanPhase("Pinging Mesh Pulse…");
      setScanning("mesh");

      let meshPeerCount = 0;
      try {
        const subnet = freshIp ? freshIp.split(".").slice(0, 3).join(".") : "";
        const meshResult = await getMeshResult(
          sessionId, studentId, sessionWifiName, freshIp, subnet
        );
        meshPeerCount = meshResult.peersDetected;
      } catch { /* ignore — Bluetooth unavailable */ }

      result.meshPeers = meshPeerCount;

      const meshScore =
        meshPeerCount >= 4 ? 15 :
        meshPeerCount >= 3 ? 12 :
        meshPeerCount >= 2 ? 9  :
        meshPeerCount === 1 ? 6  : 0;

      updateSignal("mesh", {
        status: meshPeerCount >= 2 ? "ok" : meshPeerCount === 1 ? "warn" : "fail",
        score:  meshScore,
        detail: `${meshPeerCount} node${meshPeerCount !== 1 ? "s" : ""} in range`,
      });

      // ── 5. Pattern Shadow — behavioral baseline ────────────────────────
      setScanPhase("Reading Pattern Shadow…");
      setScanning("pattern");

      const suspicion = await fetchPattern();
      result.patternSuspicion = suspicion;

      const patternScore =
        suspicion <= 10 ? 5 :
        suspicion <= 30 ? 4 :
        suspicion <= 50 ? 3 :
        suspicion <= 70 ? 1 : 0;

      updateSignal("pattern", {
        status: patternScore >= 4 ? "ok" : patternScore >= 2 ? "warn" : "fail",
        score:  patternScore,
        detail: suspicion <= 10 ? "Clean history" : `Suspicion: ${suspicion}`,
      });

      // ── 6. Biometric Ghost — face liveness (injected via setLiveness) ──
      // FIX: check if liveness was already completed before this point
      // (e.g. user did face scan before startCollection was called).
      // If livenessRef has a verified result, apply it immediately instead
      // of leaving biometric in "scanning" state forever.
      setScanPhase("Awaiting Biometric Ghost…");
      if (livenessRef.current.verified) {
        // Liveness already completed — apply immediately
        result.livenessVerified  = true;
        result.livenessChallenge = livenessRef.current.challenge;
        updateSignal("biometric", {
          status: "ok",
          score:  8,
          detail: `Challenge: ${livenessRef.current.challenge}`,
        });
      } else {
        updateSignal("biometric", {
          status: "scanning",
          score:  0,
          detail: "Face scan pending…",
        });
      }

      setCollected(result);
      setScanPhase("Scan complete");
      return result;

    } catch (err) {
      console.error("Signal collection failed:", err);
      setScanPhase("Scan failed");
      return null;
    } finally {
      setIsScanning(false);
    }
  }, [
    studentId, sessionId, sessionLat, sessionLon,
    radiusMeters, sessionWifiName, token,
    getPosition, detectNetwork, refreshLocalIp, getMeshResult,
    fetchPattern, fetchWifiPeers, updateSignal, setScanning,
  ]);

  // ── Inject liveness after FaceVerificationModal ────────────────────────

  const setLiveness = useCallback((verified: boolean, challenge: string) => {
    livenessRef.current = { verified, challenge };
    const bioScore = verified ? 8 : 0;
    updateSignal("biometric", {
      status: verified ? "ok" : "fail",
      score:  bioScore,
      detail: verified ? `Challenge: ${challenge}` : "Liveness failed",
    });
    setCollected(prev =>
      prev ? { ...prev, livenessVerified: verified, livenessChallenge: challenge } : null
    );
  }, [updateSignal]);

  // ── Reset ──────────────────────────────────────────────────────────────

  const reset = useCallback(() => {
    setSignals(INITIAL_SIGNALS.map(s => ({ ...s })));
    setCollected(null);
    setIsScanning(false);
    setScanPhase("idle");
    livenessRef.current = { verified: false, challenge: "" };
  }, []);

  return { signals, collected, isScanning, scanPhase, startCollection, setLiveness, reset };
}