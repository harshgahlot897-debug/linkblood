import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import BloodGroupSelect from "../components/BloodGroupSelect";
import { toast } from "sonner";
import { User as UserIcon } from "lucide-react";

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    city: user?.city || "",
    blood_group: user?.blood_group || "O+",
    role: user?.role || "both",
    last_donated: user?.last_donated?.slice(0, 10) || "",
  });
  const [saving, setSaving] = useState(false);

  const upd = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (payload.last_donated) {
        payload.last_donated = new Date(payload.last_donated).toISOString();
      } else {
        delete payload.last_donated;
      }
      await api.put("/users/me", payload);
      await refreshUser();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto animate-slide-up" data-testid="profile-page">
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-lg bg-slate-900 text-white flex items-center justify-center">
          <UserIcon size={22} />
        </div>
        <div>
          <h1 className="heading text-2xl font-black tracking-tight">Profile</h1>
          <p className="text-sm text-slate-500">{user?.email}</p>
        </div>
      </div>

      <form onSubmit={save} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-4">
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">Name</Label>
          <Input value={form.name} onChange={(e)=>upd("name", e.target.value)} className="h-12 mt-1" data-testid="profile-name-input" />
        </div>
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">Phone</Label>
          <Input value={form.phone} onChange={(e)=>upd("phone", e.target.value)} className="h-12 mt-1" data-testid="profile-phone-input" />
        </div>
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">City</Label>
          <Input value={form.city} onChange={(e)=>upd("city", e.target.value)} className="h-12 mt-1" data-testid="profile-city-input" />
        </div>
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold mb-2 block">Blood group</Label>
          <BloodGroupSelect value={form.blood_group} onChange={(v)=>upd("blood_group", v)} testPrefix="profile" />
        </div>
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">Role</Label>
          <Select value={form.role} onValueChange={(v)=>upd("role", v)}>
            <SelectTrigger className="h-12 mt-1" data-testid="profile-role-select"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="donor">Donor</SelectItem>
              <SelectItem value="recipient">Recipient</SelectItem>
              <SelectItem value="both">Both</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-widest font-semibold">Last donation date</Label>
          <Input type="date" value={form.last_donated} onChange={(e)=>upd("last_donated", e.target.value)} className="h-12 mt-1" data-testid="profile-lastdonated-input" />
        </div>
        <Button type="submit" disabled={saving} className="h-12 bg-rose-600 hover:bg-rose-700 font-semibold" data-testid="profile-save-btn">
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </form>
    </div>
  );
}
