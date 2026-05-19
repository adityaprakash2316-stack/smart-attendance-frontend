// src/hooks/use-bluetooth.ts
import { useState, useCallback } from "react";

export interface BluetoothResult {
  detected: boolean;
  rssi:     number | null;
  deviceId: string | null;
}

export function useBluetooth() {
  const [result,   setResult]   = useState<BluetoothResult>({ detected: false, rssi: null, deviceId: null });
  const [scanning, setScanning] = useState(false);

  const scan = useCallback(async (_sessionBeaconId?: string): Promise<BluetoothResult> => {
    setScanning(true);
    await new Promise(r => setTimeout(r, 300));
    const nativeRssi = (window as any).__nativeBluetoothRssi;
    const nativeId   = (window as any).__nativeBluetoothId;
    const res: BluetoothResult = {
      detected: typeof nativeRssi === "number",
      rssi:     typeof nativeRssi === "number" ? nativeRssi : null,
      deviceId: nativeId ?? null,
    };
    setResult(res);
    setScanning(false);
    return res;
  }, []);

  const scanForTeacher = scan;

  return { result, scanning, scan, scanForTeacher, supported: false };
}