import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Droplet, Bell, Home, Siren, History, User, LogOut, Shield, Inbox, Search } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { toast } from "sonner";
import { useWebSocket } from "../hooks/useWebSocket";

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  const fetchUnread = async () => {
    try {
      const { data } = await api.get("/notifications");
      setUnread(data.filter((n) => !n.is_read).length);
    } catch {}
  };

  useEffect(() => { if (user) fetchUnread(); }, [user, location.pathname]);

  useWebSocket((evt) => {
    if (evt.event === "notification") {
      setUnread((u) => u + 1);
      const msg = evt.data?.message || "New notification";
      if (evt.data?.type === "sos_alert") {
        toast.error(msg, { duration: 10000 });
      } else {
        toast(msg);
      }
    }
    if (evt.event === "new_message") {
      toast("New chat message");
    }
  });

  const doLogout = () => {
    logout();
    navigate("/login");
  };

  const navItems = [
    { to: "/", label: "Home", icon: Home, testid: "nav-home" },
    { to: "/sos", label: "SOS", icon: Siren, testid: "nav-sos" },
    { to: "/donors", label: "Donors", icon: Search, testid: "nav-donors" },
    { to: "/incoming", label: "Alerts", icon: Inbox, testid: "nav-incoming" },
    { to: "/history", label: "History", icon: History, testid: "nav-history" },
    { to: "/profile", label: "Profile", icon: User, testid: "nav-profile" },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/80 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2" data-testid="brand-link">
            <div className="h-8 w-8 rounded-md bg-rose-600 text-white flex items-center justify-center shadow">
              <Droplet size={18} fill="white" />
            </div>
            <span className="heading font-black text-lg tracking-tight">BloodLink</span>
          </Link>
          <div className="flex items-center gap-2">
            {user?.is_admin && (
              <Link to="/admin">
                <Button variant="outline" size="sm" className="h-9" data-testid="nav-admin-btn">
                  <Shield size={16} className="mr-1" /> Admin
                </Button>
              </Link>
            )}
            <Link to="/notifications" className="relative" data-testid="notifications-bell">
              <Button variant="ghost" size="icon" className="h-10 w-10 relative">
                <Bell size={20} />
                {unread > 0 && (
                  <Badge className="absolute -top-1 -right-1 h-5 min-w-[20px] p-0 px-1 text-[10px] bg-rose-600 hover:bg-rose-600" data-testid="notifications-unread-count">
                    {unread}
                  </Badge>
                )}
              </Button>
            </Link>
            <Button variant="ghost" size="icon" className="h-10 w-10" onClick={doLogout} data-testid="logout-btn">
              <LogOut size={18} />
            </Button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 pb-24 md:pb-6">{children}</main>

      {/* Bottom nav (mobile) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-xl border-t border-slate-200 z-40">
        <div className="grid grid-cols-6">
          {navItems.map((it) => {
            const Icon = it.icon;
            const active = location.pathname === it.to;
            return (
              <Link
                key={it.to}
                to={it.to}
                data-testid={it.testid}
                className={`flex flex-col items-center justify-center py-2 ${active ? "text-rose-600" : "text-slate-600"}`}
              >
                <Icon size={20} />
                <span className="text-[10px] mt-0.5 font-medium">{it.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Sidebar (desktop) — use as a second row under top bar for simplicity */}
      <nav className="hidden md:block fixed bottom-6 left-1/2 -translate-x-1/2 bg-white border border-slate-200 shadow-lg rounded-full px-2 py-1 z-40">
        <div className="flex items-center gap-1">
          {navItems.map((it) => {
            const Icon = it.icon;
            const active = location.pathname === it.to;
            return (
              <Link
                key={it.to}
                to={it.to}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition ${active ? "bg-rose-600 text-white" : "text-slate-700 hover:bg-slate-100"}`}
              >
                <Icon size={16} />
                <span>{it.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
