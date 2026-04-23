import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import { Link } from "react-router-dom";

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get("/notifications");
      setItems(data);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const markRead = async (id) => {
    await api.put(`/notifications/${id}/read`);
    load();
  };

  const markAll = async () => {
    await api.put(`/notifications/read-all`);
    load();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 animate-slide-up" data-testid="notifications-page">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
            <Bell size={20} />
          </div>
          <h1 className="heading text-2xl font-black tracking-tight">Notifications</h1>
        </div>
        <Button variant="outline" size="sm" onClick={markAll} data-testid="mark-all-read-btn">
          <CheckCheck size={16} className="mr-1" /> Mark all read
        </Button>
      </div>

      {loading && <p className="text-slate-500">Loading...</p>}
      {!loading && items.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-slate-500">No notifications yet</p>
        </div>
      )}

      <div className="space-y-2">
        {items.map((n) => (
          <div key={n.id} className={`p-4 rounded-lg border ${n.is_read ? "bg-white border-slate-200" : "bg-rose-50 border-rose-200"}`} data-testid={`notification-${n.id}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                {n.request_id ? (
                  <Link to={`/requests/${n.request_id}`} className="font-semibold hover:underline">{n.message}</Link>
                ) : (
                  <p className="font-semibold">{n.message}</p>
                )}
                <p className="text-xs text-slate-500 mt-1">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {!n.is_read && (
                <button onClick={()=>markRead(n.id)} className="text-xs text-rose-600 font-semibold hover:underline">Mark read</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
