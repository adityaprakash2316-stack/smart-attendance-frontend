// src/components/ui/SecuritySettingsPanel.tsx
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, Wifi, Radio, Clock, Save, Loader2,
  CheckCircle2, AlertTriangle, Info, RefreshCw,
  Lock, Sliders, Eye,
} from "lucide-react";
import { useSecuritySettings } from "@/hooks/useSecuritySettings";

// ── Helpers ───────────────────────────────────────────────────────────────────

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function trustColor(score: number) {
  if (score >= 75) return { bar: "bg-emerald-500", text: "text-emerald-600", badge: "bg-emerald-100 text-emerald-700" };
  if (score >= 50) return { bar: "bg-amber-400",   text: "text-amber-600",   badge: "bg-amber-100 text-amber-700"   };
  return               { bar: "bg-red-500",         text: "text-red-600",     badge: "bg-red-100 text-red-600"       };
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionHeading({
  icon, title, subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0">
        {icon}
      </div>
      <div>
        <p className="text-sm font-bold text-slate-800">{title}</p>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

function SliderField({
  label,
  description,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  colorFn,
  icon,
  tip,
}: {
  label:       string;
  description: string;
  value:       number;
  min:         number;
  max:         number;
  step?:       number;
  unit:        string;
  onChange:    (v: number) => void;
  colorFn?:    (v: number) => { bar: string; text: string; badge: string };
  icon:        React.ReactNode;
  tip?:        string;
}) {
  const [showTip, setShowTip] = useState(false);
  const pct    = ((value - min) / (max - min)) * 100;
  const colors = colorFn ? colorFn(value) : { bar: "bg-blue-500", text: "text-blue-600", badge: "bg-blue-100 text-blue-700" };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-slate-500">{icon}</span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold text-slate-700">{label}</span>
              {tip && (
                <button
                  type="button"
                  onClick={() => setShowTip(v => !v)}
                  className="text-slate-300 hover:text-slate-500 transition-colors"
                >
                  <Info size={12} />
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">{description}</p>
          </div>
        </div>
        <span className={`text-sm font-black px-3 py-1 rounded-full ${colors.badge}`}>
          {value}{unit}
        </span>
      </div>

      <AnimatePresence>
        {showTip && tip && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-blue-50 border border-blue-100 rounded-xl px-3 py-2 text-xs text-blue-700"
          >
            💡 {tip}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative pt-1">
        {/* Track background */}
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <motion.div
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className={`h-full rounded-full ${colors.bar}`}
          />
        </div>
        {/* Native range input — transparent, sits on top */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={e => onChange(clamp(Number(e.target.value), min, max))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer h-2 mt-0"
          style={{ WebkitAppearance: "slider-horizontal" }}
        />
        {/* Visible thumb */}
        <div
          className={`absolute top-0 w-4 h-4 -mt-1 rounded-full border-2 border-white shadow-md ${colors.bar} transition-all`}
          style={{ left: `calc(${pct}% - 8px)` }}
        />
      </div>

      <div className="flex justify-between text-[10px] text-slate-300 font-medium">
        <span>{min}{unit}</span>
        <span>{Math.round((min + max) / 2)}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function SecuritySettingsPanel() {
  const { settings, loading, saving, error, success, saveSettings } = useSecuritySettings();

  const [local, setLocal] = useState<{
    minTrustScore:        number;
    totalWifiPeersNeeded: number;
    meshPeerCountNeeded:  number;
    totalHearTimeNeeded:  number;
  } | null>(null);

  // Sync local state once settings load
  if (settings && !local) {
    setLocal({
      minTrustScore:        settings.minTrustScore,
      totalWifiPeersNeeded: settings.totalWifiPeersNeeded,
      meshPeerCountNeeded:  settings.meshPeerCountNeeded,
      totalHearTimeNeeded:  settings.totalHearTimeNeeded,
    });
  }

  const handleSave = async () => {
    if (!local) return;
    await saveSettings(local);
  };

  const handleReset = () => {
    if (!settings) return;
    setLocal({
      minTrustScore:        settings.minTrustScore,
      totalWifiPeersNeeded: settings.totalWifiPeersNeeded,
      meshPeerCountNeeded:  settings.meshPeerCountNeeded,
      totalHearTimeNeeded:  settings.totalHearTimeNeeded,
    });
  };

  const isDirty = local && settings && (
    local.minTrustScore        !== settings.minTrustScore        ||
    local.totalWifiPeersNeeded !== settings.totalWifiPeersNeeded ||
    local.meshPeerCountNeeded  !== settings.meshPeerCountNeeded  ||
    local.totalHearTimeNeeded  !== settings.totalHearTimeNeeded
  );

  // ── Loading state ────────────────────────────────────────────────────────

  if (loading || !local) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 size={28} className="animate-spin" />
          <p className="text-sm">Loading security settings…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-2xl bg-slate-900 flex items-center justify-center">
            <Shield size={20} className="text-white" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Security Settings</h2>
            <p className="text-xs text-slate-400">Configure anti-proxy thresholds for attendance verification</p>
          </div>
        </div>
        {settings?.updatedAt && (
          <div className="text-right hidden sm:block">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider">Last updated</p>
            <p className="text-xs font-semibold text-slate-600">
              {new Date(settings.updatedAt).toLocaleDateString("en-IN", {
                day: "2-digit", month: "short", year: "numeric",
              })}
            </p>
            {settings.updatedBy && (
              <p className="text-[10px] text-slate-400">by {settings.updatedBy}</p>
            )}
          </div>
        )}
      </div>

      {/* ── Error banner ── */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm"
          >
            <AlertTriangle size={15} className="flex-shrink-0" />
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Trust Score Card ── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
      >
        <SectionHeading
          icon={<Eye size={16} />}
          title="Trust Score Threshold"
          subtitle="Minimum score a student must achieve to be marked present"
        />

        <SliderField
          label="Minimum Trust Score"
          description="Students scoring below this are marked FLAGGED"
          value={local.minTrustScore}
          min={0}
          max={100}
          step={5}
          unit="%"
          onChange={v => setLocal(p => p ? { ...p, minTrustScore: v } : p)}
          colorFn={trustColor}
          icon={<Shield size={15} />}
          tip="Recommended: 60–75%. Too high = many false flags. Too low = proxy students slip through."
        />

        {/* Visual guide */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {[
            { label: "Too Lenient",  range: "0–49%",   cls: "bg-red-50 border-red-200 text-red-600"     },
            { label: "Recommended", range: "50–74%",   cls: "bg-amber-50 border-amber-200 text-amber-600" },
            { label: "Strict",      range: "75–100%",  cls: "bg-emerald-50 border-emerald-200 text-emerald-600" },
          ].map(g => (
            <div key={g.label} className={`border rounded-xl px-3 py-2 text-center ${g.cls}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider">{g.label}</p>
              <p className="text-xs font-semibold mt-0.5">{g.range}</p>
            </div>
          ))}
        </div>
      </motion.div>

      {/* ── Network Verification Card ── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06 }}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6"
      >
        <SectionHeading
          icon={<Sliders size={16} />}
          title="Network Verification"
          subtitle="Peer detection thresholds to confirm physical presence"
        />

        <SliderField
          label="WiFi Peers Required"
          description="Min. nearby WiFi devices student must detect"
          value={local.totalWifiPeersNeeded}
          min={0}
          max={20}
          unit=" peers"
          onChange={v => setLocal(p => p ? { ...p, totalWifiPeersNeeded: v } : p)}
          icon={<Wifi size={15} />}
          tip="Higher = harder to spoof. Set based on typical classroom density. 3–5 is a good starting point."
        />

        <div className="h-px bg-slate-100" />

        <SliderField
          label="Mesh Peers Required"
          description="Min. peer-to-peer mesh connections needed"
          value={local.meshPeerCountNeeded}
          min={0}
          max={10}
          unit=" peers"
          onChange={v => setLocal(p => p ? { ...p, meshPeerCountNeeded: v } : p)}
          icon={<Radio size={15} />}
          tip="Mesh peers are harder to fake than WiFi. Even 1–2 adds strong anti-proxy protection."
        />

        <div className="h-px bg-slate-100" />

        <SliderField
          label="Heartbeat Duration"
          description="Total seconds student must maintain heartbeat"
          value={local.totalHearTimeNeeded}
          min={5}
          max={120}
          step={5}
          unit="s"
          onChange={v => setLocal(p => p ? { ...p, totalHearTimeNeeded: v } : p)}
          icon={<Clock size={15} />}
          tip="10–30s is typical. Too short = easy to spoof. Too long = frustrates genuine students."
        />
      </motion.div>

      {/* ── Live Preview ── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-slate-900 rounded-2xl p-5 text-white"
      >
        <div className="flex items-center gap-2 mb-4">
          <Lock size={14} className="text-slate-400" />
          <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Current Policy Preview</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Min Trust",    value: `${local.minTrustScore}%`,           icon: <Shield size={13} />,  color: "text-emerald-400" },
            { label: "WiFi Peers",   value: `≥ ${local.totalWifiPeersNeeded}`,   icon: <Wifi size={13} />,    color: "text-blue-400"    },
            { label: "Mesh Peers",   value: `≥ ${local.meshPeerCountNeeded}`,    icon: <Radio size={13} />,   color: "text-purple-400"  },
            { label: "Heartbeat",    value: `${local.totalHearTimeNeeded}s`,     icon: <Clock size={13} />,   color: "text-amber-400"   },
          ].map(s => (
            <div key={s.label} className="bg-white/10 rounded-xl px-3 py-3 text-center">
              <div className={`flex justify-center mb-1 ${s.color}`}>{s.icon}</div>
              <p className="text-base font-black">{s.value}</p>
              <p className="text-[10px] text-white/40 uppercase tracking-wider mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      </motion.div>

      {/* ── Actions ── */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3">
          <AnimatePresence>
            {success && (
              <motion.span
                initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600"
              >
                <CheckCircle2 size={13} /> Settings saved!
              </motion.span>
            )}
          </AnimatePresence>
          {isDirty && !success && (
            <span className="flex items-center gap-1.5 text-xs text-amber-600 font-semibold">
              <AlertTriangle size={12} /> Unsaved changes
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-500 hover:text-slate-800 border border-slate-200 hover:border-slate-300 rounded-xl transition-all"
            >
              <RefreshCw size={13} /> Reset
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={saving || !isDirty}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold px-5 py-2.5 rounded-xl transition-all shadow-sm active:scale-95"
          >
            {saving
              ? <><Loader2 size={14} className="animate-spin" /> Saving…</>
              : <><Save size={14} /> Save Settings</>}
          </button>
        </div>
      </div>

    </div>
  );
}