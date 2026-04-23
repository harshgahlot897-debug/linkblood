import { useState, useCallback } from "react";

const ERROR_MESSAGES = {
  1: "Location permission denied. Enable it in your browser's address-bar icon.",
  2: "Location unavailable. Laptops often can't get GPS — try moving to WiFi or enter your city manually.",
  3: "Location request timed out. Try again or enter coordinates manually.",
};

function getPosition(opts) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, opts);
  });
}

export function useGeolocation() {
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const request = useCallback(async () => {
    if (!navigator.geolocation) {
      const msg = "Geolocation is not supported by this browser";
      setError(msg);
      throw new Error(msg);
    }
    setLoading(true);
    setError(null);
    try {
      // Tier 1: high-accuracy (GPS) — short timeout for laptops without GPS
      let pos;
      try {
        pos = await getPosition({ enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 });
      } catch (e1) {
        // Tier 2: low-accuracy (WiFi/IP) — longer timeout, accept stale
        pos = await getPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
      }
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCoords(c);
      setLoading(false);
      return c;
    } catch (err) {
      const msg = ERROR_MESSAGES[err?.code] || err?.message || "Could not get location";
      setError(msg);
      setLoading(false);
      const wrapped = new Error(msg);
      wrapped.code = err?.code;
      throw wrapped;
    }
  }, []);

  // Manual override (when GPS just won't work on a laptop)
  const setManual = useCallback((lat, lng) => {
    const c = { lat: Number(lat), lng: Number(lng) };
    setCoords(c);
    setError(null);
    return c;
  }, []);

  return { coords, error, loading, request, setManual };
}
