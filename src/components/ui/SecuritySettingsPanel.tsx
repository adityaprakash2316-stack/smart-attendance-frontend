import { useState, useEffect } from "react";
import { Shield, Wifi, Radio, Clock, Save, Info } from "lucide-react";
import { useSecuritySettings } from "../../hooks/useSecuritySettings";

export default function SecuritySettingsPanel() {
  const { settings, loading, saving, error, success, saveSettings } = useSecuritySettings();

  const [wifiPeers,  setWifiPeers]  = useState(3);
  const [meshPeers,  setMeshPeers]  = useState(2);
  const [hearTime,   setHearTime]   = useState(10);

  // Populate form once settings load
  useEffect(() => {
    if (settings) {
      setWifiPeers(settings.totalWifiPeersNeeded);
      setMeshPeers(settings.meshPeerCountNeeded);
      setHearTime(settings.totalHearTimeNeeded);
    }
  }, [settings]);

  const handleSave = () => {
    saveSettings({
      totalWifiPeersNeeded: wifiPeers,
      meshPeerCountNeeded:  meshPeers,
      totalHearTimeNeeded:  hearTime,
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-gray-400">
        <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mr-3" />
        Loading security settings…
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">

      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 bg-blue-600/20 rounded-xl">
          <Shield className="w-6 h-6 text-blue-400" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-white">Security Settings</h2>
          <p className="text-sm text-gray-400">
            Anti-proxy thresholds for attendance validation
          </p>
        </div>
      </div>

      {/* Settings card */}
      <div className="bg-gray-800/60 border border-gray-700 rounded-2xl p-6 space-y-6">

        {/* WiFi Peers */}
        <SettingRow
          icon={<Wifi className="w-5 h-5 text-cyan-400" />}
          label="Total WiFi Peers Needed"
          description="Minimum number of nearby WiFi access points a student must detect to be considered on-campus."
          value={wifiPeers}
          min={1}
          max={20}
          onChange={setWifiPeers}
          unit="peers"
        />

        <Divider />

        {/* Mesh Peers */}
        <SettingRow
          icon={<Radio className="w-5 h-5 text-purple-400" />}
          label="Mesh Peer Count Needed"
          description="Minimum number of mesh / Bluetooth peers the student's device must discover during the session."
          value={meshPeers}
          min={1}
          max={15}
          onChange={setMeshPeers}
          unit="peers"
        />

        <Divider />

        {/* Hear Time */}
        <SettingRow
          icon={<Clock className="w-5 h-5 text-green-400" />}
          label="Total Hear Time Needed"
          description="Total seconds the student's device must continuously receive the classroom audio beacon."
          value={hearTime}
          min={1}
          max={120}
          onChange={setHearTime}
          unit="seconds"
        />
      </div>

      {/* Last updated info */}
      {settings && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Info className="w-3.5 h-3.5" />
          Last updated by <span className="text-gray-400 font-medium">{settings.updatedBy}</span>
          &nbsp;on {new Date(settings.updatedAt).toLocaleString()}
        </div>
      )}

      {/* Feedback */}
      {error && (
        <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="px-4 py-3 bg-green-500/10 border border-green-500/30 rounded-xl text-green-400 text-sm">
          ✅ Settings saved successfully.
        </div>
      )}

      {/* Save button */}
      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 px-6 py-3
                   bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800
                   text-white font-semibold rounded-xl transition-colors"
      >
        {saving
          ? <><div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" /> Saving…</>
          : <><Save className="w-4 h-4" /> Save Security Settings</>
        }
      </button>
    </div>
  );
}

/* ─── Sub-components ─────────────────────────────── */

function SettingRow({
  icon, label, description, value, min, max, onChange, unit,
}: {
  icon: React.ReactNode;
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  unit: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-white font-semibold text-sm">{label}</span>
      </div>
      <p className="text-gray-400 text-xs leading-relaxed">{description}</p>

      <div className="flex items-center gap-4">
        {/* Slider */}
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="flex-1 h-2 rounded-full appearance-none bg-gray-700
                     accent-blue-500 cursor-pointer"
        />
        {/* Number input */}
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={e => {
            const v = Math.min(max, Math.max(min, Number(e.target.value)));
            onChange(v);
          }}
          className="w-20 text-center bg-gray-900 border border-gray-600
                     text-white rounded-lg px-2 py-1.5 text-sm
                     focus:outline-none focus:border-blue-500"
        />
        <span className="text-gray-400 text-xs w-12">{unit}</span>
      </div>

      {/* Range labels */}
      <div className="flex justify-between text-xs text-gray-600 px-0.5">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function Divider() {
  return <hr className="border-gray-700" />;
}