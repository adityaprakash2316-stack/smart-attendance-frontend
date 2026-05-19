// src/hooks/use-validation-engine.ts
import { useState, useCallback } from "react";
import { generateDeviceFingerprint } from "@/lib/device-fingerprint";

export interface ValidationCheck {
  name: string;
  key: string;
  passed: boolean;
  detail: string;
  icon: "gps" | "wifi" | "bluetooth" | "device" | "mesh" | "spoof";
}

export interface ValidationResult {
  checks: ValidationCheck[];
  suspicious: boolean;
  suspiciousReasons: string[];
  allPassed: boolean;
  deviceFingerprint: string | null;
  mockLocationDetected: boolean;
  wifiBssidMatch: boolean;
}

function detectMockLocation(coords: GeolocationCoordinates): { isMock: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const latStr = coords.latitude.toString();
  const lonStr = coords.longitude.toString();
  const latDecimals = latStr.includes(".") ? latStr.split(".")[1].length : 0;
  const lonDecimals = lonStr.includes(".") ? lonStr.split(".")[1].length : 0;

  if (latDecimals <= 2 && lonDecimals <= 2) reasons.push("Coordinates suspiciously rounded (possible mock)");
  if (coords.accuracy === 0) reasons.push("GPS accuracy is exactly 0 (likely mock)");
  if (coords.accuracy > 0 && coords.accuracy < 1) reasons.push("GPS accuracy unrealistically precise (<1m)");
  if (coords.altitude === 0 && coords.altitudeAccuracy === null) reasons.push("Altitude data missing (possible mock)");
  if (coords.speed !== null && coords.speed < 0) reasons.push("Negative speed reported (impossible)");

  return { isMock: reasons.length >= 2, reasons };
}

async function validateDevice(
  storedFingerprint: string | null | undefined
): Promise<{ valid: boolean; fingerprint: string; reason?: string }> {
  const currentFingerprint = await generateDeviceFingerprint();
  if (!storedFingerprint) return { valid: true, fingerprint: currentFingerprint, reason: "No device bound yet" };
  const match = currentFingerprint === storedFingerprint;
  return { 
    valid: match, 
    fingerprint: currentFingerprint, 
    reason: match ? undefined : "Device fingerprint mismatch — different device detected" 
  };
}

export function useValidationEngine() {
  const [validating, setValidating] = useState(false);
  const [result, setResult] = useState<ValidationResult | null>(null);

  const runValidation = useCallback(
    async ({
      position,
      sessionLat,
      sessionLon,
      radiusMeters,
      bluetoothResult,
      networkInfo,
      meshPeerCount,
      storedDeviceFingerprint,
      coords,
      sessionWifiBssid,
      sessionWifiName,
      wifiLocked,
    }: {
      position: { latitude: number; longitude: number };
      sessionLat: number;
      sessionLon: number;
      radiusMeters: number;
      bluetoothResult: { detected: boolean; rssi: number | null; deviceId: string | null };
      networkInfo: { 
        type: string; 
        isWifi: boolean; 
        bssid?: string;
        localIp?: string;      // ← Added for flexibility
        subnet?: string;       // ← Added
        averageRssi?: number;
      };
      meshPeerCount: number;
      storedDeviceFingerprint: string | null | undefined;
      coords?: GeolocationCoordinates;
      sessionWifiBssid?: string;
      sessionWifiName?: string;
      wifiLocked?: boolean;
    }): Promise<ValidationResult> => {
      setValidating(true);

      const checks: ValidationCheck[] = [];
      const suspiciousReasons: string[] = [];

      // 1. GPS Distance
      const R = 6371000;
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const dLat = toRad(sessionLat - position.latitude);
      const dLon = toRad(sessionLon - position.longitude);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(position.latitude)) * Math.cos(toRad(sessionLat)) * Math.sin(dLon / 2) ** 2;
      const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const gpsPassed = distance <= radiusMeters;

      checks.push({
        name: "GPS Location",
        key: "gps",
        passed: gpsPassed,
        detail: `${Math.round(distance)}m away (max ${radiusMeters}m)`,
        icon: "gps",
      });
      if (!gpsPassed) suspiciousReasons.push(`GPS distance ${Math.round(distance)}m exceeds ${radiusMeters}m radius`);

      // 2. Mock Location Detection
      let mockDetected = false;
      if (coords) {
        const mockCheck = detectMockLocation(coords);
        mockDetected = mockCheck.isMock;
        checks.push({
          name: "Spoof Detection",
          key: "spoof",
          passed: !mockDetected,
          detail: mockDetected ? mockCheck.reasons[0] : "No spoofing indicators detected",
          icon: "spoof",
        });
        if (mockDetected) suspiciousReasons.push(...mockCheck.reasons);
      }

      // 3. WiFi / Network
      let wifiBssidMatch = false;
      if (wifiLocked && sessionWifiBssid && sessionWifiBssid.trim() !== "") {
        const studentBssid = networkInfo.bssid || "";
        wifiBssidMatch = studentBssid ? 
          studentBssid.toLowerCase() === sessionWifiBssid.toLowerCase() : 
          networkInfo.isWifi;
      } else {
        wifiBssidMatch = networkInfo.isWifi;
      }

      checks.push({
        name: "WiFi Network",
        key: "wifi",
        passed: wifiBssidMatch,
        detail: wifiBssidMatch
          ? `Connected to WiFi${sessionWifiName ? ` (${sessionWifiName})` : ""}`
          : `Not connected to WiFi. Required: ${sessionWifiName || "Classroom WiFi"}`,
        icon: "wifi",
      });
      if (!wifiBssidMatch) suspiciousReasons.push("WiFi requirement not met");

      // 4. Bluetooth
      const RSSI_THRESHOLD = -75;
      const btPassed = bluetoothResult.detected && (bluetoothResult.rssi ?? -100) >= RSSI_THRESHOLD;
      checks.push({
        name: "Bluetooth Proximity",
        key: "bluetooth",
        passed: btPassed,
        detail: bluetoothResult.detected
          ? `RSSI: ${bluetoothResult.rssi} dBm (min ${RSSI_THRESHOLD})`
          : "No Bluetooth signal detected",
        icon: "bluetooth",
      });

      // 5. Device Binding
      const deviceCheck = await validateDevice(storedDeviceFingerprint);
      checks.push({
        name: "Device Binding",
        key: "device",
        passed: deviceCheck.valid,
        detail: deviceCheck.valid ? "Registered device confirmed" : deviceCheck.reason || "Mismatch",
        icon: "device",
      });
      if (!deviceCheck.valid) suspiciousReasons.push("Device fingerprint does not match registered device");

      // 6. Mesh Peers
      const meshPassed = meshPeerCount >= 1;
      checks.push({
        name: "Mesh Peers",
        key: "mesh",
        passed: meshPassed,
        detail: meshPeerCount >= 1
          ? `${meshPeerCount} peer(s) detected nearby`
          : "No peers detected (weak signal)",
        icon: "mesh",
      });

      const allPassed = checks.every((c) => c.passed);
      const suspicious = suspiciousReasons.length > 0 || mockDetected;

      const validationResult: ValidationResult = {
        checks,
        suspicious,
        suspiciousReasons,
        allPassed,
        deviceFingerprint: deviceCheck.fingerprint,
        mockLocationDetected: mockDetected,
        wifiBssidMatch,
      };

      setResult(validationResult);
      setValidating(false);
      return validationResult;
    },
    []
  );

  return { validating, result, runValidation };
}