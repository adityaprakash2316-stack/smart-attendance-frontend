import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "../lib/api";

export interface SecuritySettings {
  id: number;
  minTrustScore: number;                    // ← NEW
  totalWifiPeersNeeded: number;
  meshPeerCountNeeded: number;
  totalHearTimeNeeded: number;
  updatedBy: string;
  updatedAt: string;
}

export function useSecuritySettings() {
  const [settings, setSettings] = useState<SecuritySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Temporary mock data until backend is ready
      const mockData: SecuritySettings = {
        id: 1,
        minTrustScore: 60,                    // ← NEW
        totalWifiPeersNeeded: 3,
        meshPeerCountNeeded: 2,
        totalHearTimeNeeded: 10,
        updatedBy: "Admin",
        updatedAt: new Date().toISOString(),
      };
      
      setSettings(mockData);
    } catch (err) {
      console.error(err);
      setError("Failed to load security settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const saveSettings = async (values: Omit<SecuritySettings, "id" | "updatedBy" | "updatedAt">) => {
    try {
      setSaving(true);
      setError(null);
      
      // Mock save
      console.log("Saving settings:", values);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      
      // Update local state
      setSettings(prev => prev ? { 
        ...prev, 
        ...values, 
        updatedAt: new Date().toISOString() 
      } : null);
    } catch (err) {
      console.error(err);
      setError("Failed to save settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return { settings, loading, saving, error, success, saveSettings };
}