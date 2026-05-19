// src/components/AttendanceHelpSection.tsx
import { HelpCircle, MapPin, Wifi, Shield, QrCode, AlertTriangle } from "lucide-react";

export default function AttendanceHelpSection() {
  const tips = [
    { icon: <MapPin size={16} className="text-teal-600" />,      title: "GPS Location",    desc: "Enable location permission. Stay within the classroom geofence (usually 50–100m)." },
    { icon: <Wifi size={16} className="text-blue-500" />,        title: "College WiFi",    desc: "Connect to the college WiFi network before checking in. Do not use mobile data." },
    { icon: <Shield size={16} className="text-amber-500" />,     title: "Trust Score",     desc: "Your score is calculated from GPS + WiFi + nearby peers. 80+ is needed for FINAL_PRESENT." },
    { icon: <QrCode size={16} className="text-purple-500" />,    title: "QR Check-in",     desc: "If GPS is weak, use the QR code your teacher displays. Scan it or enter the token manually." },
    { icon: <AlertTriangle size={16} className="text-red-400" />, title: "Flagged?",       desc: "Flagged means your check-in needs teacher review. This happens with low peer count or weak signal." },
  ];

  return (
    <div className="bg-white rounded-xl shadow p-5 space-y-3">
      <h3 className="font-semibold text-sm flex items-center gap-2">
        <HelpCircle size={16} className="text-teal-600" />
        How Attendance Works
      </h3>
      <div className="space-y-3">
        {tips.map(tip => (
          <div key={tip.title} className="flex gap-3">
            <div className="mt-0.5 shrink-0">{tip.icon}</div>
            <div>
              <p className="text-xs font-semibold text-gray-700">{tip.title}</p>
              <p className="text-xs text-gray-500 mt-0.5">{tip.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}