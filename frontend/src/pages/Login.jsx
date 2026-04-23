import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Droplet } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="h-14 w-14 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-lg">
            <Droplet size={28} fill="white" />
          </div>
          <h1 className="heading text-4xl font-black tracking-tighter">BloodLink</h1>
          <p className="text-slate-600 text-sm">Real-time blood donor network</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm">
          <h2 className="heading text-2xl font-bold mb-1">Sign in</h2>
          <p className="text-sm text-slate-500 mb-6">Continue saving lives</p>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div>
              <Label htmlFor="email" className="text-xs uppercase tracking-widest font-semibold">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} required className="h-12 mt-1" data-testid="login-email-input" />
            </div>
            <div>
              <Label htmlFor="password" className="text-xs uppercase tracking-widest font-semibold">Password</Label>
              <Input id="password" type="password" value={password} onChange={(e)=>setPassword(e.target.value)} required className="h-12 mt-1" data-testid="login-password-input" />
            </div>
            <Button type="submit" disabled={loading} className="h-12 bg-rose-600 hover:bg-rose-700 text-base font-semibold" data-testid="login-submit-btn">
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>
          <p className="text-sm text-slate-600 mt-5 text-center">
            New to BloodLink?{" "}
            <Link to="/register" className="text-rose-600 font-semibold hover:underline" data-testid="register-link">Create account</Link>
          </p>
        </div>
        <p className="text-xs text-slate-400 text-center mt-6">
          Admin demo: admin@bloodlink.com / admin123
        </p>
      </div>
    </div>
  );
}
