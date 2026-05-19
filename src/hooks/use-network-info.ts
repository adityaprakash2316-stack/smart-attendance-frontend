// src/hooks/use-network-info.ts
import { useState, useCallback, useRef } from "react";

export interface NetworkInfo {
  type: string;
  isWifi: boolean;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  averageRssi?: number;
  signalStrength?: string;
}

export async function getLocalIpViaWebRTC(): Promise<string> {
  return new Promise((resolve) => {
    const pc = new (window.RTCPeerConnection || (window as any).webkitRTCPeerConnection)({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    pc.createDataChannel("dummy");
    pc.createOffer()
      .then((offer) => pc.setLocalDescription(offer))
      .catch(() => resolve(""));

    pc.onicecandidate = (event) => {
      if (event.candidate?.candidate) {
        const match = event.candidate.candidate.match(/(\d{1,3}\.){3}\d{1,3}/);
        if (match) {
          pc.close();
          resolve(match[0]);
        }
      }
    };

    setTimeout(() => {
      pc.close();
      resolve("");
    }, 3000);
  });
}

export function deriveSubnet(ip: string): string {
  if (!ip || !ip.includes(".")) return "";
  const parts = ip.split(".");
  return parts.length >= 3 ? `${parts[0]}.${parts[1]}.${parts[2]}.0` : ip;
}

export function useNetworkInfo() {
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo>({
    type: "unknown",
    isWifi: false,
  });
  const [loading, setLoading] = useState(false);
  const cachedIpRef = useRef<string>("");

  const refreshLocalIp = useCallback(async (): Promise<string> => {
    const ip = await getLocalIpViaWebRTC();
    if (ip) cachedIpRef.current = ip;
    return ip;
  }, []);

  const detectNetwork = useCallback((): NetworkInfo => {
    setLoading(true);
    try {
      const connection = (navigator as any).connection ||
                         (navigator as any).mozConnection ||
                         (navigator as any).webkitConnection;

      let type = "unknown";
      let effectiveType: string | undefined;
      let downlink: number | undefined;
      let rtt: number | undefined;

      if (connection) {
        type = connection.type || "unknown";
        effectiveType = connection.effectiveType;
        downlink = connection.downlink;
        rtt = connection.rtt;
      }

      let isWifi = type === "wifi" || type === "ethernet";

      if (!isWifi && navigator.onLine && type === "unknown") {
        isWifi = (effectiveType === "4g" || effectiveType === "3g") ||
                 (downlink !== undefined && downlink >= 2) ||
                 (rtt !== undefined && rtt <= 120) ||
                 Boolean(cachedIpRef.current);
      }

      const info: NetworkInfo = {
        type,
        isWifi,
        effectiveType,
        downlink,
        rtt,
        averageRssi: -65,
        signalStrength: "Good",
      };

      setNetworkInfo(info);
      return info;
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    networkInfo,
    detectNetwork,
    refreshLocalIp,
    localIp: cachedIpRef.current,
    loading,
  };
}