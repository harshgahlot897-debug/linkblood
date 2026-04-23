import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { toast } from "sonner";

// Small list of common Indian cities with approx coords — used as fast manual fallback
const CITY_PRESETS = [
  { name: "Delhi", lat: 28.6139, lng: 77.2090 },
  { name: "Mumbai", lat: 19.0760, lng: 72.8777 },
  { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
  { name: "Hyderabad", lat: 17.3850, lng: 78.4867 },
  { name: "Chennai", lat: 13.0827, lng: 80.2707 },
  { name: "Kolkata", lat: 22.5726, lng: 88.3639 },
  { name: "Pune", lat: 18.5204, lng: 73.8567 },
  { name: "Ahmedabad", lat: 23.0225, lng: 72.5714 },
];

export default function ManualLocationDialog({ open, onOpenChange, onPick, errorMsg }) {
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");

  const pickCity = (c) => {
    onPick({ lat: c.lat, lng: c.lng });
    toast.success(`Location set to ${c.name}`);
    onOpenChange(false);
  };

  const submit = (e) => {
    e.preventDefault();
    const la = Number(lat);
    const ln = Number(lng);
    if (!la || !ln || la < -90 || la > 90 || ln < -180 || ln > 180) {
      toast.error("Enter valid coordinates");
      return;
    }
    onPick({ lat: la, lng: ln });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="manual-location-dialog">
        <DialogHeader>
          <DialogTitle className="heading text-xl font-bold">Set location manually</DialogTitle>
          {errorMsg && <p className="text-sm text-rose-600 mt-1">{errorMsg}</p>}
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-widest font-semibold mb-2 block">Quick pick</Label>
            <div className="grid grid-cols-2 gap-2">
              {CITY_PRESETS.map((c) => (
                <Button
                  key={c.name}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => pickCity(c)}
                  data-testid={`manual-city-${c.name.toLowerCase()}`}
                  className="justify-start"
                >
                  {c.name}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <div className="h-px flex-1 bg-slate-200" /> or enter coordinates <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={submit} className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Latitude</Label>
              <Input value={lat} onChange={(e)=>setLat(e.target.value)} placeholder="e.g. 28.6139" className="h-11 mt-1" data-testid="manual-lat-input" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Longitude</Label>
              <Input value={lng} onChange={(e)=>setLng(e.target.value)} placeholder="e.g. 77.2090" className="h-11 mt-1" data-testid="manual-lng-input" />
            </div>
            <DialogFooter className="col-span-2">
              <Button type="submit" className="w-full h-11 bg-rose-600 hover:bg-rose-700 font-semibold" data-testid="manual-save-btn">
                Save location
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
