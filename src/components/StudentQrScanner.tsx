// src/components/StudentQrScanner.tsx
import { useState, useRef, useEffect } from "react";
import { QrCode, Camera, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { validateQrToken, markAttendance, getActiveSessions } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useGeolocation } from "@/hooks/use-geolocation";
import { useNetworkInfo } from "@/hooks/use-network-info";
import { toast } from "sonner";

type ScanState = "idle" | "scanning" | "validating" | "success" | "error";

export default function StudentQrScanner() {
  const { profile } = useAuth();
  const { getPosition } = useGeolocation();
  const { networkInfo, refreshLocalIp } = useNetworkInfo();

  const [scanState,   setScanState]   = useState<ScanState>("idle");
  const [token,       setToken]       = useState("");
  const [message,     setMessage]     = useState("");
  const [manualToken, setManualToken] = useState("");

  const storedStudent = JSON.parse(localStorage.getItem("student") || "{}");
  const studentId     = profile?.id ?? storedStudent?.id;
  const studentName   = profile?.name ?? storedStudent?.name ?? "Student";
  const studentBatch  = (profile?.batch ?? storedStudent?.batch ?? "").toUpperCase();

  const handleValidate = async (qrToken: string) => {
    if (!qrToken.trim()) return;
    setScanState("validating");
    setMessage("");

    try {
      const validation = await validateQrToken(qrToken.trim());

      if (!validation.valid) {
        setScanState("error");
        setMessage(validation.reason || "Invalid or expired QR code");
        return;
      }

      const sessionId = validation.sessionId;

      // Get GPS position
      let position = { latitude: 0, longitude: 0 };
      try { position = await getPosition(); } catch { /* GPS optional for QR */ }

      const freshIp = await refreshLocalIp();

      // Get active session details
      let subject  = "General";
      let classroom = "";
      try {
        const sessions = await getActiveSessions(studentBatch);
        const arr = Array.isArray(sessions) ? sessions : [];
        const match = arr.find((s: any) => s.id === sessionId);
        if (match) { subject = match.subject; classroom = match.classroom; }
      } catch { /* ignore */ }

      await markAttendance({
        studentId:       Number(studentId),
        studentName,
        batch:           studentBatch,
        date:            new Date().toISOString().split("T")[0],
        trustScore:      70, // QR check-in gets a base score
        latitude:        position.latitude,
        longitude:       position.longitude,
        networkType:     networkInfo.type,
        meshPeers:       0,
        wifiPeers:       0,
        onWifi:          networkInfo.isWifi,
        averageRssi:     networkInfo.averageRssi,
        insideGeofence:  true,
        sessionDuration: 6,
        sessionId,
        subject,
        classroom,
      });

      setScanState("success");
      setMessage(`Attendance marked for ${subject}!`);
      toast.success(`QR check-in successful — ${subject}`);

    } catch (err: any) {
      setScanState("error");
      setMessage(err.message || "Check-in failed. Try again.");
      toast.error("QR check-in failed");
    }
  };

  return (
    <div className="space-y-4">
      {/* Manual token entry */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-700">
          Enter QR Token Manually
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Paste QR token here..."
            className="flex-1 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <Button
            onClick={() => handleValidate(manualToken)}
            disabled={scanState === "validating" || !manualToken.trim()}
            className="bg-teal-600 hover:bg-teal-700 text-white"
          >
            {scanState === "validating"
              ? <Loader2 size={16} className="animate-spin" />
              : "Verify"}
          </Button>
        </div>
      </div>

      {/* Status display */}
      {scanState === "success" && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg p-3">
          <CheckCircle2 size={18} className="text-green-600" />
          <span className="text-sm text-green-700 font-medium">{message}</span>
        </div>
      )}

      {scanState === "error" && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3">
          <AlertTriangle size={18} className="text-red-500" />
          <span className="text-sm text-red-600">{message}</span>
        </div>
      )}

      {/* QR scanner placeholder — requires a library like html5-qrcode */}
      <div className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center">
        <QrCode size={48} className="mx-auto mb-3 text-gray-300" />
        <p className="text-sm text-gray-400 mb-1">Camera QR scanning</p>
        <p className="text-xs text-gray-300">
          Install <code>html5-qrcode</code> and integrate here, or use the manual token field above.
        </p>
      </div>

      <div className="text-xs text-gray-400 flex items-center gap-1.5">
        <Badge variant="outline" className="text-[10px]">TIP</Badge>
        Ask your teacher for the QR code or token displayed on their screen.
      </div>
    </div>
  );
}