import React, { useState } from "react";
import { api } from "../lib/api";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { Slider } from "../components/ui/slider";
import { Search, Map as MapIcon, List, MapPin, Users, WifiOff } from "lucide-react";
import BloodGroupSelect from "../components/BloodGroupSelect";
import MapView from "../components/MapView";
import { useGeolocation } from "../hooks/useGeolocation";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { Badge } from "../components/ui/badge";
import ManualLocationDialog from "../components/ManualLocationDialog";

const CACHE_KEY = "bloodlink_last_donor_search";

export default function Donors() {
  const { user } = useAuth();
  const { coords, request: requestLoc, loading: locLoading, setManual } = useGeolocation();
  const [bloodGroup, setBloodGroup] = useState(user?.blood_group || "O+");
  const [radius, setRadius] = useState(10);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [view, setView] = useState("map");
  const [center, setCenter] = useState(null);
  const [offline, setOffline] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualErr, setManualErr] = useState("");

  const search = async () => {
    let loc = coords || user?.location;
    if (!loc) {
      try { loc = await requestLoc(); } catch (err) {
        setManualErr(err.message || "Location required to search donors");
        setManualOpen(true);
        return;
      }
    }
    setSearching(true);
    setOffline(false);
    try {
      const { data } = await api.get("/users/donors/search", {
        params: { blood_group: bloodGroup, lat: loc.lat, lng: loc.lng, radius_km: radius },
      });
      setResults(data);
      setCenter(loc);
      // Cache for offline fallback
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        blood_group: bloodGroup, radius_km: radius, center: loc, results: data, cached_at: new Date().toISOString(),
      }));
      toast.success(`${data.length} donor(s) found`);
    } catch (err) {
      // Offline fallback
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          setResults(parsed.results || []);
          setCenter(parsed.center || null);
          setOffline(true);
          toast("Showing last cached results (offline)");
        } catch {
          toast.error("Search failed and no cache available");
        }
      } else {
        toast.error(err.response?.data?.detail || "Search failed");
      }
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-slide-up" data-testid="donors-page">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
          <Users size={20} />
        </div>
        <div>
          <h1 className="heading text-2xl font-black tracking-tight">Find Donors</h1>
          <p className="text-sm text-slate-500">Compatible donors near you</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-5">
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold mb-2 block">Blood group needed</Label>
          <BloodGroupSelect value={bloodGroup} onChange={setBloodGroup} testPrefix="donors" />
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <Label className="text-xs uppercase tracking-widest font-semibold">Search radius</Label>
            <span className="font-bold text-rose-600" data-testid="donors-radius-display">{radius} km</span>
          </div>
          <Slider value={[radius]} onValueChange={(v)=>setRadius(v[0])} min={5} max={50} step={5} data-testid="donors-radius-slider" />
        </div>
        <div className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
          <MapPin size={18} className="text-slate-600 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Your location</p>
            <p className="text-xs text-slate-500">
              {(coords || user?.location) ? `${(coords || user.location).lat.toFixed(4)}, ${(coords || user.location).lng.toFixed(4)}` : "Not detected"}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <Button type="button" variant="outline" size="sm" onClick={async () => {
              try { await requestLoc(); } catch (err) {
                setManualErr(err.message || "Could not detect location"); setManualOpen(true);
              }
            }} disabled={locLoading} data-testid="donors-detect-location-btn">
              {locLoading ? "..." : "Detect"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={()=>{ setManualErr(""); setManualOpen(true); }} data-testid="donors-manual-location-btn">
              Manual
            </Button>
          </div>
        </div>
        <Button onClick={search} disabled={searching} className="h-12 bg-rose-600 hover:bg-rose-700 font-semibold" data-testid="donors-search-btn">
          <Search size={18} className="mr-2" /> {searching ? "Searching..." : "Search donors"}
        </Button>
      </div>

      {offline && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 text-sm" data-testid="offline-banner">
          <WifiOff size={16} /> Offline — showing last cached results.
        </div>
      )}

      {results.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <p className="font-semibold text-slate-700" data-testid="donors-results-count">{results.length} donor{results.length !== 1 ? "s" : ""} nearby</p>
            <div className="inline-flex rounded-md border border-slate-200 overflow-hidden bg-white">
              <button
                onClick={()=>setView("map")}
                className={`px-3 py-2 text-sm font-medium flex items-center gap-1 ${view === "map" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-50"}`}
                data-testid="view-toggle-map"
              >
                <MapIcon size={14} /> Map
              </button>
              <button
                onClick={()=>setView("list")}
                className={`px-3 py-2 text-sm font-medium flex items-center gap-1 ${view === "list" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-50"}`}
                data-testid="view-toggle-list"
              >
                <List size={14} /> List
              </button>
            </div>
          </div>

          {view === "map" && center && (
            <MapView center={center} myLocation={center} donors={results} radiusKm={radius} height="55vh" />
          )}

          {view === "list" && (
            <div className="space-y-2" data-testid="donors-list">
              {results.map((d) => (
                <div key={d.id} className="bg-white border border-slate-200 rounded-lg p-4 flex items-center gap-4" data-testid={`donor-card-${d.id}`}>
                  <div className="h-12 w-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center font-black">
                    {d.blood_group}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">{d.name}</p>
                    <p className="text-xs text-slate-500">{d.city || "No city"} · {d.distance_km} km away</p>
                    {d.last_donated && (
                      <p className="text-[11px] text-slate-400">Last donation: {new Date(d.last_donated).toLocaleDateString()}</p>
                    )}
                  </div>
                  <Badge variant="outline" className="text-rose-600 border-rose-200 font-bold">{d.distance_km} km</Badge>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <ManualLocationDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        onPick={(loc)=>{ setManual(loc.lat, loc.lng); toast.success("Location set"); }}
        errorMsg={manualErr}
      />
    </div>
  );
}
