import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api, URGENCY_MAP, STATUS_LABEL } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import StatusTracker from "../components/StatusTracker";
import MapView from "../components/MapView";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { Send, Phone, MapPin, Clock } from "lucide-react";
import { useWebSocket } from "../hooks/useWebSocket";

export default function RequestDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [req, setReq] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    try {
      const { data } = await api.get(`/requests/${id}`);
      setReq(data);
      if (data.matched_donor_id && [data.recipient_id, data.matched_donor_id].includes(user?.id)) {
        const { data: msgs } = await api.get(`/requests/${id}/messages`);
        setMessages(msgs);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [id]);

  useWebSocket((evt) => {
    if (evt.event === "new_message" && evt.data?.request_id === id) {
      setMessages((m) => [...m, evt.data]);
    }
    if (evt.event === "notification" && evt.data?.request_id === id) {
      loadAll();
    }
  });

  const accept = async () => {
    try {
      await api.post(`/requests/${id}/accept`);
      toast.success("You accepted the request");
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    }
  };

  const decline = async () => {
    try {
      await api.post(`/requests/${id}/decline`);
      toast("Declined");
      navigate("/incoming");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    }
  };

  const setStatus = async (status) => {
    try {
      await api.put(`/requests/${id}/status`, { status });
      toast.success(`Status: ${STATUS_LABEL[status]}`);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    }
  };

  const sendMsg = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    try {
      const { data } = await api.post(`/requests/${id}/messages`, { message: input });
      setMessages((m) => [...m, data]);
      setInput("");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    }
  };

  if (loading) return <div className="text-slate-500">Loading...</div>;
  if (!req) return <div className="text-slate-500">Request not found</div>;

  const isRecipient = user?.id === req.recipient_id;
  const isMatchedDonor = user?.id === req.matched_donor_id;
  const isInvitedDonor = !isRecipient && !isMatchedDonor;
  const urgency = URGENCY_MAP[req.urgency];
  const chatEnabled = (isRecipient || isMatchedDonor) && !!req.matched_donor_id;

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-slide-up" data-testid="request-detail-page">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Badge className={`${urgency.cls} uppercase tracking-wider font-bold`} data-testid="request-urgency-badge">{urgency.label}</Badge>
              <Badge variant="outline" className="font-bold text-rose-600 border-rose-200">{req.blood_group}</Badge>
            </div>
            <h1 className="heading text-2xl font-black tracking-tight">{req.hospital || "Emergency request"}</h1>
            <p className="text-sm text-slate-500 flex items-center gap-1 mt-1">
              <Clock size={14} /> {new Date(req.created_at).toLocaleString()}
            </p>
            {req.notes && <p className="text-sm text-slate-700 mt-2">{req.notes}</p>}
          </div>
          <Badge className="bg-slate-900 text-white">{STATUS_LABEL[req.status]}</Badge>
        </div>
      </div>

      {/* Status tracker */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="heading text-lg font-bold mb-4">Status</h3>
        <StatusTracker status={req.status} />
      </div>

      {/* Actions */}
      {isInvitedDonor && req.status === "requested" && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-5">
          <p className="font-semibold mb-3">You've been alerted for this request</p>
          <div className="flex gap-3">
            <Button onClick={accept} className="flex-1 h-12 bg-rose-600 hover:bg-rose-700 font-semibold" data-testid="accept-request-btn">Accept</Button>
            <Button onClick={decline} variant="outline" className="flex-1 h-12 font-semibold" data-testid="decline-request-btn">Decline</Button>
          </div>
        </div>
      )}

      {isMatchedDonor && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5 space-y-3">
          <p className="font-semibold text-green-800">You're matched. Contact the recipient:</p>
          <div className="flex items-center gap-2 text-sm"><Phone size={14} /> <span className="font-semibold">{req.recipient_name}</span> · {req.recipient_phone}</div>
          {req.status === "donor_found" && (
            <Button onClick={()=>setStatus("en_route")} className="h-11 bg-slate-900 hover:bg-slate-800" data-testid="set-enroute-btn">Mark En Route</Button>
          )}
          {req.status === "en_route" && (
            <Button onClick={()=>setStatus("completed")} className="h-11 bg-green-600 hover:bg-green-700" data-testid="set-completed-btn">Mark Completed</Button>
          )}
        </div>
      )}

      {isRecipient && req.matched_donor_id && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5">
          <p className="font-semibold text-green-800">Donor matched: {req.matched_donor_name}</p>
          {req.status !== "completed" && (
            <Button onClick={()=>setStatus("completed")} className="mt-3 h-11 bg-green-600 hover:bg-green-700" data-testid="recipient-mark-completed-btn">Mark completed</Button>
          )}
        </div>
      )}

      {/* Map — only if we have location */}
      {req.location && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <MapPin size={18} className="text-rose-600" />
            <h3 className="heading text-lg font-bold">Location</h3>
          </div>
          <MapView center={req.location} myLocation={req.location} radiusKm={req.radius_km} height="40vh" />
        </div>
      )}

      {/* Chat */}
      {chatEnabled && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden" data-testid="chat-panel">
          <div className="p-4 border-b border-slate-200">
            <h3 className="heading text-lg font-bold">Chat</h3>
          </div>
          <div className="p-4 h-64 overflow-y-auto space-y-2 bg-slate-50">
            {messages.length === 0 && <p className="text-sm text-slate-400 text-center py-8">No messages yet</p>}
            {messages.map((m) => {
              const mine = m.sender_id === user?.id;
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[70%] px-3 py-2 rounded-lg ${mine ? "bg-rose-600 text-white" : "bg-white border border-slate-200"}`}>
                    <p className="text-xs font-semibold mb-0.5 opacity-80">{m.sender_name}</p>
                    <p className="text-sm">{m.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <form onSubmit={sendMsg} className="p-3 border-t border-slate-200 flex gap-2">
            <Input value={input} onChange={(e)=>setInput(e.target.value)} placeholder="Type a message..." className="h-11" data-testid="chat-input" />
            <Button type="submit" className="h-11 bg-rose-600 hover:bg-rose-700" data-testid="chat-send-btn"><Send size={16} /></Button>
          </form>
        </div>
      )}
    </div>
  );
}
