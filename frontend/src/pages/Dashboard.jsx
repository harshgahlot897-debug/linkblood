import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Siren, MapPin, Users, Activity, Droplet } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Switch } from "../components/ui/switch";
import { api } from "../lib/api";
import { toast } from "sonner";
import { useGeolocation } from "../hooks/useGeolocation";
import { Button } from "../components/ui/button";
import ManualLocationDialog from "../components/ManualLocationDialog";

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const { coords, request: requestLoc, loading: locLoading } = useGeolocation();
  const [stats, setStats] = useState({ active: 0, completed: 0 });
  const [manualOpen, setManualOpen] = useState(false);
  const [manualErr, setManualErr] = useState("");

  const fetchStats = async () => {
    try {
      const { data } = await api.get("/requests/me");
      setStats({
        active: data.filter((r) => ["requested", "donor_found", "en_route"].includes(r.status)).length,
        completed: data.filter((r) => r.status === "completed").length,
      });
    } catch {}
  };

  useEffect(() => { if (user) fetchStats(); }, [user]);

  const toggleAvailability = async (val) => {
    try {
      let loc = coords || user.location;
      if (val && !loc) {
        try { loc = await requestLoc(); } catch (err) {
          setManualErr(err.message || "GPS unavailable on this device");
          setManualOpen(true);
          return;
        }
      }
      if (loc) {
        await api.put("/users/me/location", { lat: loc.lat, lng: loc.lng });
      }
      await api.put("/users/me/availability", { is_available: val });
      await refreshUser();
      toast.success(val ? "You're available for donations" : "Availability turned off");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update");
    }
  };

  const updateLocation = async () => {
    try {
      const loc = await requestLoc();
      await api.put("/users/me/location", { lat: loc.lat, lng: loc.lng });
      await refreshUser();
      toast.success("Location updated");
    } catch (err) {
      setManualErr(err.message || "Could not detect location");
      setManualOpen(true);
    }
  };

  const saveManualLocation = async (loc) => {
    try {
      await api.put("/users/me/location", { lat: loc.lat, lng: loc.lng });
      await refreshUser();
      toast.success("Location saved");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to save location");
    }
  };

  return (
    <div className="space-y-6 animate-slide-up" data-testid="dashboard-page">
      {/* Hero */}
      <div className="bg-gradient-to-br from-rose-50 to-white border border-slate-200 rounded-2xl p-6 md:p-8">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] font-semibold text-rose-600 mb-2">Welcome back</p>
            <h1 className="heading text-3xl md:text-4xl font-black tracking-tighter">Hi, {user?.name}</h1>
            <p className="text-slate-600 mt-1">Blood type <span className="font-bold text-rose-600">{user?.blood_group}</span> · {user?.city || "No city set"}</p>
          </div>
          <div className="flex items-center gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3">
            <div>
              <p className="text-xs uppercase tracking-widest font-semibold text-slate-500">Availability</p>
              <p className="font-bold text-sm">{user?.is_available ? "Available" : "Offline"}</p>
            </div>
            <Switch
              checked={!!user?.is_available}
              onCheckedChange={toggleAvailability}
              data-testid="availability-toggle"
            />
          </div>
        </div>
      </div>

      {/* SOS CTA */}
      <div className="bg-white border-2 border-rose-200 rounded-2xl p-6 md:p-8 flex flex-col items-center text-center">
        <p className="text-xs uppercase tracking-[0.2em] font-semibold text-slate-500 mb-2">Emergency</p>
        <h2 className="heading text-2xl font-bold mb-4">Need blood urgently?</h2>
        <Link to="/sos">
          <button
            className="h-32 w-32 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black text-lg shadow-xl active:scale-95 transition-all sos-pulse flex items-center justify-center"
            data-testid="sos-emergency-button"
          >
            <div className="flex flex-col items-center gap-1">
              <Siren size={32} />
              <span>SOS</span>
            </div>
          </button>
        </Link>
        <p className="text-sm text-slate-500 mt-4">Instantly alert nearby donors</p>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-4">
        <Link to="/history" className="bg-white border border-slate-200 rounded-xl p-5 hover:border-rose-300 transition-colors" data-testid="stat-active-card">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
              <Activity size={20} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest font-semibold text-slate-500">Active</p>
              <p className="heading text-2xl font-bold">{stats.active}</p>
            </div>
          </div>
        </Link>
        <Link to="/history" className="bg-white border border-slate-200 rounded-xl p-5 hover:border-rose-300 transition-colors" data-testid="stat-completed-card">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center">
              <Droplet size={20} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest font-semibold text-slate-500">Completed</p>
              <p className="heading text-2xl font-bold">{stats.completed}</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Location card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start gap-4">
          <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
            <MapPin size={20} />
          </div>
          <div className="flex-1">
            <p className="font-semibold">Your location</p>
            <p className="text-sm text-slate-500">
              {user?.location ? `${user.location.lat.toFixed(4)}, ${user.location.lng.toFixed(4)}` : "Not set"}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <Button variant="outline" size="sm" onClick={updateLocation} disabled={locLoading} data-testid="update-location-btn">
              {locLoading ? "Getting..." : "Detect GPS"}
            </Button>
            <Button variant="ghost" size="sm" onClick={()=>{ setManualErr(""); setManualOpen(true); }} data-testid="manual-location-btn">
              Set manually
            </Button>
          </div>
        </div>
      </div>

      {/* Incoming alerts link */}
      <Link to="/incoming" className="block bg-slate-900 text-white rounded-xl p-5 hover:bg-slate-800 transition-colors" data-testid="incoming-alerts-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-rose-600 text-white flex items-center justify-center">
              <Users size={20} />
            </div>
            <div>
              <p className="font-semibold">Incoming donation alerts</p>
              <p className="text-sm text-slate-300">Check who needs you</p>
            </div>
          </div>
          <span className="text-rose-400">→</span>
        </div>
      </Link>

      <ManualLocationDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        onPick={saveManualLocation}
        errorMsg={manualErr}
      />
    </div>
  );
}
