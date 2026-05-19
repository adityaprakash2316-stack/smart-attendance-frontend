// src/hooks/use-mesh-network.ts
import { useState, useCallback, useRef, useEffect } from "react";
import { getLocalIpViaWebRTC, deriveSubnet } from "./use-network-info";

const API_BASE = (() => {
  const env = (import.meta as any).env;
  if (env?.VITE_API_BASE) return env.VITE_API_BASE;
  const h = window.location.hostname;
  return (h === "localhost" || h === "127.0.0.1")
    ? "http://localhost:8081"
    : `http://${h}:8081`;
})();

const MIN_PEERS_REQUIRED = 1;
const PRESENCE_INTERVAL_MS = 20_000;

export interface PeerInfo {
  studentId:   string;
  studentName: string;
  subnet:      string;
  timestamp:   number;
}

export interface WifiMeshResult {
  studentBssid:      string;
  wifiSsid:          string;
  peersDetected:     number;
  wifiPeersDetected: number;
  peerIds:           string[];
  networkType:       string;
  onWifi:            boolean;
  localIp:           string;
  subnet:            string;
  meshVerified:      boolean;
  trustScore:        number;
  reason:            string;
  verified:          boolean;
}

export function useMeshNetwork() {
  const [peers,          setPeers]          = useState<Map<string, PeerInfo>>(new Map());
  const [broadcasting,   setBroadcasting]   = useState(false);
  const [wifiMeshResult, setWifiMeshResult] = useState<WifiMeshResult | null>(null);

  const myIdRef       = useRef("");
  const myNameRef     = useRef("");
  const sessionIdRef  = useRef("");
  const heartbeatRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const presenceRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const cachedIpRef   = useRef("");
  const registeredRef = useRef("");

  useEffect(() => {
    return () => {
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      if (presenceRef.current)  clearInterval(presenceRef.current);
    };
  }, []);

  const getLocalIp = useCallback(async (): Promise<string> => {
    if (cachedIpRef.current) return cachedIpRef.current;
    const ip = await getLocalIpViaWebRTC();
    if (ip) cachedIpRef.current = ip;
    return cachedIpRef.current;
  }, []);

  const detectWifiInfo = useCallback(() => {
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    const type          = conn?.type          ?? "unknown";
    const effectiveType = conn?.effectiveType ?? "unknown";
    const downlink      = Number(conn?.downlink ?? 0);
    const rtt           = Number(conn?.rtt ?? 0);
    const onWifi = type === "wifi" || type === "ethernet" || effectiveType === "4g"
      || (type === "unknown" && downlink >= 2)
      || (type === "unknown" && rtt > 0 && rtt <= 100)
      || Boolean(cachedIpRef.current);
    return { networkType: onWifi ? "wifi" : type, onWifi, effectiveType };
  }, []);

  const token = () => localStorage.getItem("token") || "";

  const doRegister = useCallback(async (sessionId: string, studentId: string, localIp: string): Promise<boolean> => {
    if (!sessionId || !studentId || !localIp) return false;
    try {
      const res = await fetch(`${API_BASE}/mesh/peers/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ sessionId, studentId, localIp, subnet: deriveSubnet(localIp) }),
      });
      return res.ok;
    } catch { return false; }
  }, []);

  const doCount = useCallback(async (sessionId: string, studentId: string, localIp: string): Promise<{ peersOnSubnet: number }> => {
    if (!sessionId || !localIp) return { peersOnSubnet: 0 };
    try {
      const res = await fetch(`${API_BASE}/mesh/peers/count`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ sessionId, studentId, localIp, subnet: deriveSubnet(localIp) }),
      });
      if (!res.ok) return { peersOnSubnet: 0 };
      const data = await res.json();
      return { peersOnSubnet: Number(data.peersOnSubnet ?? 0) };
    } catch { return { peersOnSubnet: 0 }; }
  }, []);

  const preRegisterForSession = useCallback(async (sessionId: string, studentId: string): Promise<void> => {
    const key = `${sessionId}:${studentId}`;
    if (registeredRef.current === key) return;
    const localIp = await getLocalIp();
    if (!localIp) return;
    const ok = await doRegister(sessionId, studentId, localIp);
    if (ok) registeredRef.current = key;
    if (presenceRef.current) clearInterval(presenceRef.current);
    presenceRef.current = setInterval(async () => {
      const ip = cachedIpRef.current || await getLocalIp();
      if (ip) doRegister(sessionId, studentId, ip);
    }, PRESENCE_INTERVAL_MS);
  }, [getLocalIp, doRegister]);

  const validateWithBackend = useCallback(async (wifiPeers: number, networkType: string) => {
    try {
      const res = await fetch(`${API_BASE}/mesh/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ studentBssid: "", sessionBssid: "", wifiPeers, networkType }),
      });
      if (!res.ok) throw new Error();
      const d = await res.json();
      return { meshVerified: Boolean(d.meshVerified), trustScore: Number(d.trustScore ?? 0), reason: String(d.reason ?? "") };
    } catch {
      const mv = networkType === "wifi" && wifiPeers >= 1;
      return { meshVerified: mv, trustScore: mv ? 10 : 0, reason: mv ? "Offline fallback" : "Not verified" };
    }
  }, []);

  const sendHeartbeat = useCallback(async (sessionId: string, studentId: string, sessionBssid = "") => {
    const { networkType } = detectWifiInfo();
    const localIp = cachedIpRef.current || await getLocalIp();
    if (!localIp) return;
    await doRegister(sessionId, studentId, localIp);
    const { peersOnSubnet } = await doCount(sessionId, studentId, localIp);
    try {
      const res = await fetch(`${API_BASE}/mesh/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ studentId, sessionId, wifiPeers: peersOnSubnet, localIp, studentBssid: "", sessionBssid, networkType, wifiSsid: "" }),
      });
      if (res.ok) {
        const data = await res.json();
        const n = Math.max(peersOnSubnet, Number(data.subnetPeers ?? 0));
        if (n > 0) {
          const subnet = deriveSubnet(localIp);
          setPeers(prev => {
            const next = new Map(prev);
            for (let i = 0; i < n; i++) next.set(`peer-${i}`, { studentId: `peer-${i}`, studentName: `Peer ${i+1}`, subnet, timestamp: Date.now() });
            return next;
          });
        }
      }
    } catch { /* best-effort */ }
  }, [detectWifiInfo, getLocalIp, doRegister, doCount]);

  const startBroadcasting = useCallback((sessionId: string, studentId: string, studentName: string, sessionBssid = "") => {
    myIdRef.current = studentId; myNameRef.current = studentName; sessionIdRef.current = sessionId;
    setBroadcasting(true); setPeers(new Map());
    getLocalIp().then(ip => { if (ip) cachedIpRef.current = ip; sendHeartbeat(sessionId, studentId, sessionBssid); });
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    heartbeatRef.current = setInterval(() => sendHeartbeat(sessionId, studentId, sessionBssid), 30_000);
  }, [sendHeartbeat, getLocalIp]);

  const stopBroadcasting = useCallback(() => {
    if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
    if (presenceRef.current)  { clearInterval(presenceRef.current);  presenceRef.current  = null; }
    setBroadcasting(false); setPeers(new Map());
    sessionIdRef.current = ""; registeredRef.current = "";
  }, []);

  const getMeshResult = useCallback(async (
    sessionId?: string | number,
    studentId?: string | number,
    sessionBssid?: string,
    preLocalIp?: string,
    preSubnet?: string
  ): Promise<WifiMeshResult> => {
    const sid  = sessionId ? String(sessionId) : sessionIdRef.current;
    const stud = studentId ? String(studentId) : myIdRef.current;
    const { networkType, onWifi } = detectWifiInfo();
    let localIp = preLocalIp || cachedIpRef.current;
    if (!localIp) localIp = await getLocalIp();
    if (localIp) cachedIpRef.current = localIp;
    const subnet = preSubnet || deriveSubnet(localIp);
    let peersOnSubnet = 0;
    if (localIp) {
      const alreadyReg = registeredRef.current === `${sid}:${stud}`;
      if (!alreadyReg) { await doRegister(sid, stud, localIp); await new Promise(r => setTimeout(r, 2000)); }
      const r = await doCount(sid, stud, localIp);
      peersOnSubnet = r.peersOnSubnet;
    }
    const { meshVerified, trustScore, reason } = await validateWithBackend(peersOnSubnet, networkType);
    const result: WifiMeshResult = {
      studentBssid: "", wifiSsid: "", networkType,
      onWifi: onWifi || Boolean(localIp), localIp, subnet,
      peersDetected: peersOnSubnet, wifiPeersDetected: peersOnSubnet,
      peerIds: Array.from(peers.keys()),
      meshVerified, trustScore, reason, verified: meshVerified,
    };
    setWifiMeshResult(result);
    return result;
  }, [detectWifiInfo, getLocalIp, doRegister, doCount, validateWithBackend, peers]);

  return {
    peers, peerCount: peers.size, broadcasting, wifiMeshResult,
    startBroadcasting, stopBroadcasting, getMeshResult,
    detectWifiInfo, getLocalIp, preRegisterForSession,
    MIN_PEERS_REQUIRED,
  };
}