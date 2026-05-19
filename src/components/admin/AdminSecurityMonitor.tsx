// src/components/admin/AdminSecurityMonitor.tsx
import { useState, useEffect } from "react";
import { Shield, AlertTriangle, RefreshCw, MapPin, Wifi } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSpoofAlerts } from "@/lib/api";

interface SpoofAlert {
  id:             number;
  studentName:    string;
  date:           string;
  subject:        string;
  trustScore:     number;
  insideGeofence: boolean;
  meshPeers:      number;
  wifiPeers:      number;
  averageRssi:    number;
  onWifi:         boolean;
  reason:         string;
}

export default function AdminSecurityMonitor() {
  const [alerts,  setAlerts]  = useState<SpoofAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = () => {
    setLoading(true);
    getSpoofAlerts()
      .then(d => setAlerts(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Shield size={20} /> Security Monitor
          {alerts.length > 0 && (
            <Badge className="bg-red-100 text-red-600 ml-2">{alerts.length} alerts</Badge>
          )}
        </h2>
        <Button onClick={fetch} variant="outline" size="sm" className="gap-1.5">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-gray-400">Scanning for anomalies...</div>
      ) : alerts.length === 0 ? (
        <div className="text-center py-8 bg-green-50 border border-green-200 rounded-xl">
          <Shield size={32} className="mx-auto mb-2 text-green-400" />
          <p className="text-sm text-green-700 font-medium">No suspicious activity detected</p>
          <p className="text-xs text-green-500 mt-1">All attendance records look clean</p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map(alert => (
            <div key={alert.id} className="border border-red-200 bg-red-50 rounded-xl p-4">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="font-semibold text-sm text-red-800">{alert.studentName}</p>
                  <p className="text-xs text-red-600">{alert.subject} • {alert.date}</p>
                </div>
                <Badge className="bg-red-100 text-red-700 text-xs">
                  <AlertTriangle size={11} className="mr-1" /> Flagged
                </Badge>
              </div>
              <p className="text-xs text-red-700 bg-red-100 rounded px-2 py-1 mb-2">{alert.reason}</p>
              <div className="flex items-center gap-3 text-xs text-red-600">
                <span className="flex items-center gap-1">
                  <Shield size={11} /> Score: {alert.trustScore}%
                </span>
                <span className="flex items-center gap-1">
                  <MapPin size={11} /> {alert.insideGeofence ? "Inside" : "Outside"} geofence
                </span>
                <span className="flex items-center gap-1">
                  <Wifi size={11} /> {alert.wifiPeers} WiFi peers
                </span>
                {alert.averageRssi !== 0 && (
                  <span>{alert.averageRssi} dBm</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}