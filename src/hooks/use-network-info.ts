// src/hooks/use-network-info.ts

import { useState, useCallback, useRef } from "react";

export interface NetworkInfo {
  type:            string;
  isWifi:          boolean;
  effectiveType?:  string;
  downlink?:       number;
  rtt?:            number;
  averageRssi?:    number;
  signalStrength?: string;
  wifiBssid?:      string | null;
}

// ── WebRTC local-IP probe ──────────────────────────────────────────────────

export async function getLocalIpViaWebRTC(): Promise<string> {
  return new Promise((resolve) => {
    try {
      const pc = new (window.RTCPeerConnection ||
        (window as any).webkitRTCPeerConnection)({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });

      pc.createDataChannel("dummy");
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => resolve(""));

      pc.onicecandidate = (event) => {
        if (event.candidate?.candidate) {
          const match = event.candidate.candidate.match(/(\d{1,3}\.){3}\d{1,3}/);
          if (match && !match[0].startsWith("0.")) {
            pc.close();
            resolve(match[0]);
          }
        }
      };

      setTimeout(() => { pc.close(); resolve(""); }, 3000);
    } catch {
      resolve("");
    }
  });
}

export function deriveSubnet(ip: string): string {
  if (!ip || !ip.includes(".")) return "";
  const parts = ip.split(".");
  return parts.length >= 3 ? `${parts[0]}.${parts[1]}.${parts[2]}.0` : ip;
}

// ── Private IP check ──────────────────────────────────────────────────────
// A private IP (10.x, 172.16-31.x, 192.168.x) definitively means
// the device is on a LAN — i.e. WiFi or ethernet, not mobile data.

function isPrivateIp(ip: string): boolean {
  if (!ip) return false;
  if (ip.startsWith("10."))      return true;
  if (ip.startsWith("192.168.")) return true;
  const parts = ip.split(".").map(Number);
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

// ── RSSI estimation ────────────────────────────────────────────────────────
// FIX: prioritise downlink over rtt.
// rtt to Google's STUN server is affected by internet latency, NOT local
// WiFi quality — a fast college WiFi can have rtt=200ms to a remote server.
// Downlink is a better local signal quality proxy.
//
// Updated thresholds match the relaxed scoring in useSignalCollection.ts:
//   >= -50  → 10 pts  (excellent)
//   >= -60  →  9 pts  (good)
//   >= -67  →  8 pts  (fair — typical college WiFi)
//   >= -72  →  6 pts
//   >= -80  →  4 pts  (weak)
//   >= -90  →  2 pts

function estimateRssi(rtt?: number, downlink?: number, localIp?: string): number {
  // If we have a private LAN IP, the device is definitely on local network.
  // Use downlink as the quality signal — rtt reflects internet, not WiFi.
  if (localIp && isPrivateIp(localIp)) {
    if (downlink !== undefined) {
      if (downlink >= 20) return -45;   // excellent → 10 pts
      if (downlink >= 10) return -55;   // good      →  9 pts
      if (downlink >= 4)  return -63;   // fair      →  8 pts (4.95 Mbps lands here)
      if (downlink >= 1)  return -70;   // ok        →  6 pts
      return -78;                       // weak      →  4 pts
    }
    // Has private IP but no downlink reading — assume fair WiFi
    return -65;
  }

  // No private IP — could be mobile data. Use rtt as primary signal.
  if (rtt !== undefined) {
    if (rtt <= 20)  return -40;
    if (rtt <= 50)  return -55;
    if (rtt <= 100) return -65;
    if (rtt <= 200) return -75;
    return -88;
  }

  if (downlink !== undefined) {
    if (downlink >= 20) return -45;
    if (downlink >= 10) return -58;
    if (downlink >= 4)  return -67;
    if (downlink >= 1)  return -76;
    return -88;
  }

  return -65; // conservative default → 6 pts
}

function rssiToLabel(rssi: number): string {
  if (rssi >= -50) return "Excellent";
  if (rssi >= -60) return "Good";
  if (rssi >= -67) return "Fair";
  if (rssi >= -72) return "OK";
  if (rssi >= -80) return "Weak";
  return "Poor";
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useNetworkInfo() {
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo>({
    type:      "unknown",
    isWifi:    false,
    wifiBssid: null,
  });
  const [localIp,  setLocalIp]  = useState<string>("");
  const [loading,  setLoading]  = useState(false);
  const cachedIpRef = useRef<string>("");

  const refreshLocalIp = useCallback(async (): Promise<string> => {
    const ip = await getLocalIpViaWebRTC();
    if (ip) {
      cachedIpRef.current = ip;
      setLocalIp(ip);
    }
    return ip || cachedIpRef.current;
  }, []);

  const detectNetwork = useCallback((): NetworkInfo => {
    setLoading(true);
    try {
      const conn = (navigator as any).connection   ||
                   (navigator as any).mozConnection ||
                   (navigator as any).webkitConnection;

      let type:          string           = "unknown";
      let effectiveType: string | undefined;
      let downlink:      number | undefined;
      let rtt:           number | undefined;

      if (conn) {
        type          = conn.type          || "unknown";
        effectiveType = conn.effectiveType;
        downlink      = conn.downlink;
        rtt           = conn.rtt;
      }

      const currentIp = cachedIpRef.current;

      // ── isWifi decision ────────────────────────────────────────────────
      // Priority 1: explicit type from browser API
      let isWifi = type === "wifi" || type === "ethernet";

      // Priority 2: private LAN IP is definitive proof of local network
      // (mobile data gives public IPs, not 10.x / 192.168.x)
      if (!isWifi && isPrivateIp(currentIp)) {
        isWifi = true;
      }

      // Priority 3: heuristics when type=unknown and no private IP yet
      if (!isWifi && type === "unknown" && navigator.onLine) {
        const goodDownlink = downlink !== undefined && downlink >= 2;
        const lowRtt       = rtt      !== undefined && rtt      <= 150;
        isWifi = goodDownlink && lowRtt;
      }

      // Pass localIp to RSSI estimator so it uses downlink (not rtt) on LAN
      const averageRssi    = estimateRssi(rtt, downlink, currentIp);
      const signalStrength = rssiToLabel(averageRssi);
      const wifiBssid: string | null = null;

      const info: NetworkInfo = {
        type, isWifi, effectiveType,
        downlink, rtt, averageRssi, signalStrength, wifiBssid,
      };

      console.log("[NetworkInfo]", {
        type, effectiveType, isWifi,
        downlink, rtt, averageRssi, signalStrength,
        localIp: currentIp,
        isPrivateIp: isPrivateIp(currentIp),
      });

      setNetworkInfo(info);
      return info;
    } finally {
      setLoading(false);
    }
  }, []);

  return { networkInfo, detectNetwork, refreshLocalIp, localIp, loading };
}