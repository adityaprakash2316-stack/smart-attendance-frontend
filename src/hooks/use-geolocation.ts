// src/hooks/use-geolocation.ts
import { useState, useCallback } from "react";

export interface GeoPosition {
  latitude:  number;
  longitude: number;
  accuracy:  number;
  altitude:  number | null;
  altitudeAccuracy: number | null;
  speed:     number | null;
}

export function useGeolocation() {
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [error,    setError]    = useState<string | null>(null);
  const [loading,  setLoading]  = useState(false);

  const getPosition = useCallback((): Promise<GeoPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }
      setLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const geoPos: GeoPosition = {
            latitude:         pos.coords.latitude,
            longitude:        pos.coords.longitude,
            accuracy:         pos.coords.accuracy,
            altitude:         pos.coords.altitude,
            altitudeAccuracy: pos.coords.altitudeAccuracy,
            speed:            pos.coords.speed,
          };
          setPosition(geoPos);
          setLoading(false);
          resolve(geoPos);
        },
        (err) => {
          const msg = err.message || "Location access denied";
          setError(msg);
          setLoading(false);
          reject(new Error(msg));
        },
        {
          enableHighAccuracy: true,
          timeout:            15000,
          maximumAge:         5000,
        }
      );
    });
  }, []);

  const watchPosition = useCallback((
    onUpdate: (pos: GeoPosition) => void
  ): number => {
    return navigator.geolocation.watchPosition(
      (pos) => {
        const geoPos: GeoPosition = {
          latitude:         pos.coords.latitude,
          longitude:        pos.coords.longitude,
          accuracy:         pos.coords.accuracy,
          altitude:         pos.coords.altitude,
          altitudeAccuracy: pos.coords.altitudeAccuracy,
          speed:            pos.coords.speed,
        };
        setPosition(geoPos);
        onUpdate(geoPos);
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
  }, []);

  const clearWatch = useCallback((watchId: number) => {
    navigator.geolocation.clearWatch(watchId);
  }, []);

  return { position, error, loading, getPosition, watchPosition, clearWatch };
}