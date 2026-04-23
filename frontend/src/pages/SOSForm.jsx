import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Slider } from "../components/ui/slider";
import { Siren, MapPin } from "lucide-react";
import { api, URGENCIES } from "../lib/api";
import { toast } from "sonner";
import { useGeolocation } from "../hooks/useGeolocation";
import BloodGroupSelect from "../components/BloodGroupSelect";
import { useAuth } from "../context/AuthContext";
import ManualLocationDialog from "../components/ManualLocationDialog";

export default function SOSForm() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { coords, request: requestLoc, loading: locLoading, setManual } = useGeolocation();
  const [form, setForm] = useState({
    blood_group: user?.blood_group || "O+",
    urgency: "critical",
    hospital: "",
    notes: "",
    radius_km: 10,
  });
  const [submitting, setSubmitting] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualErr, setManualErr] = useState("");

  const currentCoords = coords || user?.location;

  const upd = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    let loc = currentCoords;
    if (!loc) {
      try { loc = await requestLoc(); } catch (err) {
        setManualErr(err.message || "Location required to send SOS");
        setManualOpen(true);
        return;
      }
    }
    setSubmitting(true);
    try {
      const { data } = await api.post("/requests", {
        ...form,
        lat: loc.lat,
        lng: loc.lng,
      });
      toast.success(`SOS sent — ${data.notified_donors?.length || 0} donor(s) alerted`);
      navigate(`/requests/${data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to send SOS");
    } finally {
      setSubmitting(false);
    }
  };

  const detect = async () => {
    try { await requestLoc(); }
    catch (err) {
      setManualErr(err.message || "Could not detect location");
      setManualOpen(true);
    }
  };

  const pickManual = (loc) => { setManual(loc.lat, loc.lng); toast.success("Location set"); };

  return (
    <div className="max-w-2xl mx-auto animate-slide-up" data-testid="sos-page">
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-lg bg-rose-600 text-white flex items-center justify-center">
          <Siren size={24} />
        </div>
        <div>
          <h1 className="heading text-3xl font-black tracking-tighter">Send SOS</h1>
          <p className="text-sm text-slate-500">Nearby matching donors will be alerted instantly</p>
        </div>
      </div>

      <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-6">
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold mb-2 block">Blood group needed</Label>
          <BloodGroupSelect value={form.blood_group} onChange={(v)=>upd("blood_group", v)} testPrefix="sos" />
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold mb-2 block">Urgency</Label>
          <div className="grid grid-cols-3 gap-2">
            {URGENCIES.map((u) => (
              <button
                key={u.value}
                type="button"
                onClick={()=>upd("urgency", u.value)}
                data-testid={`sos-urgency-${u.value}`}
                className={`h-12 rounded-md border-2 font-semibold text-sm transition-all ${form.urgency === u.value ? `${u.color} text-white border-transparent shadow` : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"}`}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">Hospital / Location name</Label>
          <Input value={form.hospital} onChange={(e)=>upd("hospital", e.target.value)} className="h-12 mt-1" placeholder="e.g. City General Hospital" data-testid="sos-hospital-input" />
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">Additional notes</Label>
          <Textarea value={form.notes} onChange={(e)=>upd("notes", e.target.value)} className="mt-1" rows={3} placeholder="Any details donors should know" data-testid="sos-notes-input" />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <Label className="text-xs uppercase tracking-widest font-semibold">Search radius</Label>
            <span className="font-bold text-rose-600" data-testid="sos-radius-display">{form.radius_km} km</span>
          </div>
          <Slider
            value={[form.radius_km]}
            onValueChange={(v)=>upd("radius_km", v[0])}
            min={5} max={50} step={5}
            data-testid="sos-radius-slider"
          />
          <div className="flex justify-between text-xs text-slate-400 mt-1">
            <span>5 km</span><span>50 km</span>
          </div>
        </div>

        <div className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
          <MapPin size={18} className="text-slate-600 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Your location</p>
            <p className="text-xs text-slate-500">
              {currentCoords ? `${currentCoords.lat.toFixed(4)}, ${currentCoords.lng.toFixed(4)}` : "Not detected"}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <Button type="button" variant="outline" size="sm" onClick={detect} disabled={locLoading} data-testid="sos-get-location-btn">
              {locLoading ? "..." : "Detect"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={()=>{ setManualErr(""); setManualOpen(true); }} data-testid="sos-manual-location-btn">
              Manual
            </Button>
          </div>
        </div>

        <Button type="submit" disabled={submitting} className="h-14 bg-rose-600 hover:bg-rose-700 text-base font-bold" data-testid="sos-submit-btn">
          <Siren size={20} className="mr-2" />
          {submitting ? "Sending SOS..." : "Send SOS Alert"}
        </Button>
      </form>

      <ManualLocationDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        onPick={pickManual}
        errorMsg={manualErr}
      />
    </div>
  );
}
