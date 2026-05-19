// src/components/TrustScoreDisplay.tsx
import { Shield, MapPin, Wifi, Network, Radio } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

interface ScoreBreakdown {
  total:     number;
  gps:       number;
  wifi:      number;
  wifiPeers: number;
  mesh:      number;
  rssi:      number;
}

interface Props {
  breakdown:     ScoreBreakdown;
  sessionStatus: "idle" | "temporary" | "final";
}

export default function TrustScoreDisplay({ breakdown, sessionStatus }: Props) {
  const items = [
    { label: "GPS / Geofence", score: breakdown.gps,       max: 25, icon: <MapPin   size={13} /> },
    { label: "College WiFi",   score: breakdown.wifi,      max: 15, icon: <Wifi     size={13} /> },
    { label: "WiFi Peers",     score: breakdown.wifiPeers, max: 25, icon: <Network  size={13} /> },
    { label: "Mesh Peers",     score: breakdown.mesh,      max: 15, icon: <Network  size={13} /> },
    { label: "Signal (RSSI)",  score: breakdown.rssi,      max: 20, icon: <Radio    size={13} /> },
  ];

  const statusLabel =
    sessionStatus === "final"     ? "Final Present" :
    breakdown.total >= 80         ? "Temp Present"  :
    breakdown.total >= 50         ? "Flagged ⚠️"    : "Absent";

  const badgeColor =
    sessionStatus === "final"     ? "bg-green-500 text-white" :
    breakdown.total >= 80         ? "bg-blue-400 text-white"  :
    breakdown.total >= 50         ? "bg-amber-400 text-white" :
                                    "bg-red-400 text-white";

  const scoreColor =
    breakdown.total >= 80  ? "text-teal-700" :
    breakdown.total >= 50  ? "text-amber-500" : "text-red-500";

  return (
    <div className="space-y-3 border rounded-lg p-4 bg-gray-50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield size={18} className="text-teal-600" />
          <span className="font-semibold text-sm">Confidence Score</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-2xl font-bold ${scoreColor}`}>
            {breakdown.total}%
          </span>
          <Badge className={badgeColor}>{statusLabel}</Badge>
        </div>
      </div>

      {items.map((item) => {
        const isRssiPenalty = item.label.includes("RSSI") && item.score < 0;
        const pct = isRssiPenalty ? 100 : item.max > 0 ? (item.score / item.max) * 100 : 0;
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex justify-between text-xs text-gray-600">
              <span className="flex items-center gap-1">{item.icon} {item.label}</span>
              <span className={
                isRssiPenalty           ? "text-red-500 font-semibold"   :
                item.score === item.max ? "text-green-600 font-semibold" :
                                          "text-orange-500 font-semibold"
              }>
                {isRssiPenalty ? `${item.score} (penalty)` : `${item.score}/${item.max}`}
              </span>
            </div>
            <Progress value={pct} className="h-1.5" />
          </div>
        );
      })}
    </div>
  );
}