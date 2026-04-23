import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Droplet } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import BloodGroupSelect from "../components/BloodGroupSelect";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "", email: "", password: "", phone: "", blood_group: "O+", role: "both", city: "",
  });
  const [loading, setLoading] = useState(false);

  const upd = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form);
      toast.success("Account created");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center gap-3 mb-6">
          <div className="h-14 w-14 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-lg">
            <Droplet size={28} fill="white" />
          </div>
          <h1 className="heading text-3xl font-black tracking-tighter">Join BloodLink</h1>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Full name</Label>
              <Input value={form.name} onChange={(e)=>upd("name", e.target.value)} required className="h-12 mt-1" data-testid="register-name-input" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Email</Label>
              <Input type="email" value={form.email} onChange={(e)=>upd("email", e.target.value)} required className="h-12 mt-1" data-testid="register-email-input" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Password</Label>
              <Input type="password" value={form.password} onChange={(e)=>upd("password", e.target.value)} required minLength={6} className="h-12 mt-1" data-testid="register-password-input" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Phone</Label>
              <Input value={form.phone} onChange={(e)=>upd("phone", e.target.value)} required className="h-12 mt-1" data-testid="register-phone-input" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">City</Label>
              <Input value={form.city} onChange={(e)=>upd("city", e.target.value)} className="h-12 mt-1" data-testid="register-city-input" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold mb-2 block">Blood group</Label>
              <BloodGroupSelect value={form.blood_group} onChange={(v)=>upd("blood_group", v)} testPrefix="register" />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest font-semibold">Role</Label>
              <Select value={form.role} onValueChange={(v)=>upd("role", v)}>
                <SelectTrigger className="h-12 mt-1" data-testid="register-role-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="donor">Donor</SelectItem>
                  <SelectItem value="recipient">Recipient</SelectItem>
                  <SelectItem value="both">Both</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={loading} className="h-12 bg-rose-600 hover:bg-rose-700 text-base font-semibold" data-testid="register-submit-btn">
              {loading ? "Creating..." : "Create account"}
            </Button>
          </form>
          <p className="text-sm text-slate-600 mt-5 text-center">
            Already have an account?{" "}
            <Link to="/login" className="text-rose-600 font-semibold hover:underline" data-testid="login-link">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
