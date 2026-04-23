import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, URGENCY_MAP, STATUS_LABEL } from "../lib/api";
import { Badge } from "../components/ui/badge";
import { History as HistoryIcon, Droplet } from "lucide-react";

export default function History() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/requests/me");
        setItems(data);
      } catch {}
      setLoading(false);
    })();
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-4 animate-slide-up" data-testid="history-page">
      <div className="flex items-center gap-3 mb-2">
        <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
          <HistoryIcon size={20} />
        </div>
        <h1 className="heading text-2xl font-black tracking-tight">My Requests</h1>
      </div>

      {loading && <p className="text-slate-500">Loading...</p>}
      {!loading && items.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Droplet className="mx-auto text-slate-300 mb-3" size={40} />
          <p className="font-semibold">No requests yet</p>
          <p className="text-sm text-slate-500">Your SOS request history will appear here.</p>
          <Link to="/sos" className="inline-block mt-4 text-rose-600 font-semibold hover:underline">Send an SOS →</Link>
        </div>
      )}

      {items.map((r) => {
        const u = URGENCY_MAP[r.urgency];
        return (
          <Link to={`/requests/${r.id}`} key={r.id} className="block bg-white border border-slate-200 rounded-xl p-5 hover:border-rose-300 transition" data-testid={`history-card-${r.id}`}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className={`${u.cls} uppercase tracking-wider`}>{u.label}</Badge>
                  <Badge variant="outline" className="font-bold text-rose-600 border-rose-200">{r.blood_group}</Badge>
                </div>
                <p className="heading font-bold text-lg">{r.hospital || "Emergency request"}</p>
                <p className="text-sm text-slate-500">{new Date(r.created_at).toLocaleString()}</p>
              </div>
              <Badge className="bg-slate-900 text-white">{STATUS_LABEL[r.status]}</Badge>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
