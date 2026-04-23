import React from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import L from "leaflet";

// Fix default icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const redIcon = new L.DivIcon({
  className: "",
  html: `<div style="width:28px;height:28px;background:#dc2626;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:white;font-weight:900;font-size:14px;">!</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const greenIcon = new L.DivIcon({
  className: "",
  html: `<div style="width:24px;height:24px;background:#16a34a;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export default function MapView({ center, donors = [], radiusKm = null, myLocation = null, height = "50vh" }) {
  if (!center) return (
    <div className="w-full rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center" style={{ height }}>
      <span className="text-slate-500 text-sm">Location required to show map</span>
    </div>
  );
  return (
    <div className="w-full rounded-lg border border-slate-200 overflow-hidden" style={{ height }} data-testid="donor-map">
      <MapContainer center={[center.lat, center.lng]} zoom={12} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {myLocation && (
          <Marker position={[myLocation.lat, myLocation.lng]} icon={redIcon}>
            <Popup>You</Popup>
          </Marker>
        )}
        {radiusKm && (
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusKm * 1000}
            pathOptions={{ color: "#e11d48", fillColor: "#e11d48", fillOpacity: 0.07 }}
          />
        )}
        {donors.map((d) => (
          d.location && (
            <Marker key={d.id} position={[d.location.lat, d.location.lng]} icon={greenIcon}>
              <Popup>
                <div className="text-sm">
                  <div className="font-bold">{d.name}</div>
                  <div>Blood: <span className="font-semibold text-rose-600">{d.blood_group}</span></div>
                  <div>{d.distance_km} km away</div>
                  {d.city && <div className="text-slate-500">{d.city}</div>}
                </div>
              </Popup>
            </Marker>
          )
        ))}
      </MapContainer>
    </div>
  );
}
