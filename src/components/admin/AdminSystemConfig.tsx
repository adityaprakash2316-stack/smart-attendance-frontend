// src/components/admin/AdminSystemConfig.tsx
import { useState, useEffect } from "react";
import { Settings, Save, Plus, Trash2, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getHolidays, addHoliday, deleteHoliday, getPublicConfig } from "@/lib/api";
import { toast } from "sonner";

interface Holiday { id: number; name: string; date: string; type: string; }

export default function AdminSystemConfig() {
  const [holidays,    setHolidays]    = useState<Holiday[]>([]);
  const [config,      setConfig]      = useState<any>(null);
  const [newHoliday,  setNewHoliday]  = useState({ name: "", date: "", type: "NATIONAL" });
  const [adding,      setAdding]      = useState(false);
  const [showHolidayForm, setShowHolidayForm] = useState(false);

  useEffect(() => {
    getHolidays().then(d => setHolidays(Array.isArray(d) ? d : [])).catch(() => {});
    getPublicConfig().then(setConfig).catch(() => {});
  }, []);

  const handleAddHoliday = async () => {
    if (!newHoliday.name || !newHoliday.date) {
      toast.error("Please fill all fields");
      return;
    }
    setAdding(true);
    try {
      const added = await addHoliday(newHoliday);
      setHolidays(prev => [...prev, added]);
      setNewHoliday({ name: "", date: "", type: "NATIONAL" });
      setShowHolidayForm(false);
      toast.success("Holiday added");
    } catch (e: any) {
      toast.error(e.message || "Failed to add holiday");
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteHoliday = async (id: number) => {
    try {
      await deleteHoliday(id);
      setHolidays(prev => prev.filter(h => h.id !== id));
      toast.success("Holiday removed");
    } catch { toast.error("Failed to remove holiday"); }
  };

  const typeColor = (type: string) => {
    const map: Record<string, string> = {
      NATIONAL: "bg-orange-100 text-orange-700",
      COLLEGE:  "bg-blue-100 text-blue-700",
      OPTIONAL: "bg-gray-100 text-gray-600",
    };
    return map[type] || "bg-gray-100 text-gray-600";
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold flex items-center gap-2">
        <Settings size={20} /> System Configuration
      </h2>

      {/* System Info */}
      {config && (
        <div className="bg-white border rounded-xl p-4 space-y-3">
          <h3 className="font-semibold text-sm text-gray-700">System Status</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "App Name",         value: config.appName },
              { label: "Version",          value: config.version },
              { label: "Peer Detection",   value: config.peerDetection   ? "✅ On" : "❌ Off" },
              { label: "Geofence",         value: config.geofenceEnabled ? "✅ On" : "❌ Off" },
              { label: "RSSI Analysis",    value: config.rssiEnabled     ? "✅ On" : "❌ Off" },
              { label: "QR Check-in",      value: config.qrEnabled       ? "✅ On" : "❌ Off" },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2">
                <span className="text-xs text-gray-500">{item.label}</span>
                <span className="text-xs font-semibold text-gray-700">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Holidays */}
      <div className="bg-white border rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <Calendar size={15} /> Holidays ({holidays.length})
          </h3>
          <Button onClick={() => setShowHolidayForm(!showHolidayForm)} size="sm" variant="outline" className="gap-1.5 text-xs">
            <Plus size={13} /> Add Holiday
          </Button>
        </div>

        {showHolidayForm && (
          <div className="bg-gray-50 border rounded-lg p-3 space-y-2">
            <input
              value={newHoliday.name}
              onChange={e => setNewHoliday(p => ({ ...p, name: e.target.value }))}
              placeholder="Holiday name (e.g. Diwali)"
              className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={newHoliday.date}
                onChange={e => setNewHoliday(p => ({ ...p, date: e.target.value }))}
                className="flex-1 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <select
                value={newHoliday.type}
                onChange={e => setNewHoliday(p => ({ ...p, type: e.target.value }))}
                className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="NATIONAL">National</option>
                <option value="COLLEGE">College</option>
                <option value="OPTIONAL">Optional</option>
              </select>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleAddHoliday} disabled={adding} size="sm"
                className="bg-teal-600 hover:bg-teal-700 text-white">
                {adding ? "Adding..." : "Add"}
              </Button>
              <Button onClick={() => setShowHolidayForm(false)} size="sm" variant="outline">
                Cancel
              </Button>
            </div>
          </div>
        )}

        {holidays.length === 0 ? (
          <p className="text-center text-gray-400 text-sm py-4">No holidays configured</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {holidays.map(h => (
              <div key={h.id} className="flex items-center justify-between border rounded-lg px-3 py-2.5 bg-gray-50">
                <div className="flex items-center gap-3">
                  <Badge className={`text-[10px] ${typeColor(h.type)}`}>{h.type}</Badge>
                  <div>
                    <p className="text-sm font-medium">{h.name}</p>
                    <p className="text-xs text-gray-400">{h.date}</p>
                  </div>
                </div>
                <button onClick={() => handleDeleteHoliday(h.id)}
                  className="text-gray-300 hover:text-red-400 transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}