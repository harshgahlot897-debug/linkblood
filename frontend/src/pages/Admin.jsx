import React, { useEffect, useState } from "react";
import { api, URGENCY_MAP, STATUS_LABEL } from "../lib/api";
import { Shield, Users, Activity, AlertTriangle, Droplet } from "lucide-react";
import { Badge } from "../components/ui/badge";
import MapView from "../components/MapView";

export default function Admin() {
  const [stats, setStats] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [s, e] = await Promise.all([
          api.get("/admin/stats"),
          api.get("/admin/emergencies"),
        ]);
        setStats(s.data);
        setEmergencies(e.data);
      } catch {}
      setLoading(false);
    })();
  }, []);

  if (loading) return <div className="text-slate-500">Loading...</div>;
  if (!stats) return <div className="text-slate-500">Access denied</div>;

  const emergencyMapPins = emergencies
    .filter((r) => r.location)
    .map((r) => ({
      id: r.id,
      name: r.hospital || r.recipient_name,
      blood_group: r.blood_group,
      city: STATUS_LABEL[r.status],
      distance_km: 0,
      location: r.location,
    }));

  const center = emergencyMapPins[0]?.location || { lat: 20.0, lng: 77.0 };

  return (
    <div className="space-y-6 animate-slide-up" data-testid="admin-page">
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 rounded-lg bg-slate-900 text-white flex items-center justify-center">
          <Shield size={22} />
        </div>
        <div>
          <h1 className="heading text-3xl font-black tracking-tighter">Admin Dashboard</h1>
          <p className="text-sm text-slate-500">Network overview</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Total Users" value={stats.total_users} color="bg-slate-100 text-slate-800" />
        <StatCard icon={Droplet} label="Donors" value={stats.total_donors} color="bg-rose-100 text-rose-600" />
        <StatCard icon={Activity} label="Active SOS" value={stats.active_requests} color="bg-amber-100 text-amber-700" />
        <StatCard icon={AlertTriangle} label="Inactive" value={stats.inactive_donors} color="bg-red-100 text-red-600" />
      </div>

      {/* By blood group */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="heading text-lg font-bold mb-4">Donors by Blood Group</h3>
        <div className="grid grid-cols-4 gap-3">
          {Object.entries(stats.by_blood_group).map(([bg, n]) => (
            <div key={bg} className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-center" data-testid={`admin-bg-${bg}`}>
              <p className="heading text-xl font-black text-rose-600">{bg}</p>
              <p className="text-2xl font-bold">{n}</p>
            </div>
          ))}
        </div>
      </div>

      {/* By city */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="heading text-lg font-bold mb-4">Top Cities</h3>
        {stats.by_city.length === 0 ? (
          <p className="text-sm text-slate-500">No data yet</p>
        ) : (
          <div className="space-y-2">
            {stats.by_city.map((c) => (
              <div key={c.city} className="flex items-center justify-between text-sm">
                <span className="font-medium">{c.city}</span>
                <Badge variant="outline">{c.count}</Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Emergencies map */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="heading text-lg font-bold mb-4">Active Emergencies</h3>
        {emergencyMapPins.length > 0 ? (
          <MapView center={center} donors={emergencyMapPins} height="50vh" />
        ) : (
          <p className="text-sm text-slate-500">No active emergencies</p>
        )}
      </div>

      {/* Emergency list */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="heading text-lg font-bold mb-4">Emergency Feed</h3>
        {emergencies.length === 0 && <p className="text-sm text-slate-500">No active requests</p>}
        <div className="space-y-2">
          {emergencies.map((r) => {
            const u = URGENCY_MAP[r.urgency];
            return (
              <div key={r.id} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge className={u.cls}>{u.label}</Badge>
                    <span className="font-bold text-rose-600">{r.blood_group}</span>
                    <span className="text-sm font-medium">{r.hospital || r.recipient_name}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{new Date(r.created_at).toLocaleString()}</p>
                </div>
                <Badge className="bg-slate-900 text-white">{STATUS_LABEL[r.status]}</Badge>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className={`h-10 w-10 rounded-lg ${color} flex items-center justify-center mb-3`}>
        <Icon size={18} />
      </div>
      <p className="text-xs uppercase tracking-widest font-semibold text-slate-500">{label}</p>
      <p className="heading text-2xl font-black mt-1">{value}</p>
    </div>
  );
}
