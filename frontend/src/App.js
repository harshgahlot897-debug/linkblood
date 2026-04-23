import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Toaster } from "./components/ui/sonner";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import SOSForm from "./pages/SOSForm";
import RequestDetail from "./pages/RequestDetail";
import Incoming from "./pages/Incoming";
import History from "./pages/History";
import Notifications from "./pages/Notifications";
import Profile from "./pages/Profile";
import Admin from "./pages/Admin";
import Donors from "./pages/Donors";
import Layout from "./components/Layout";

const Private = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
};

const Public = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>;
  if (user) return <Navigate to="/" replace />;
  return children;
};

function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Public><Login /></Public>} />
            <Route path="/register" element={<Public><Register /></Public>} />
            <Route path="/" element={<Private><Dashboard /></Private>} />
            <Route path="/sos" element={<Private><SOSForm /></Private>} />
            <Route path="/donors" element={<Private><Donors /></Private>} />
            <Route path="/requests/:id" element={<Private><RequestDetail /></Private>} />
            <Route path="/incoming" element={<Private><Incoming /></Private>} />
            <Route path="/history" element={<Private><History /></Private>} />
            <Route path="/notifications" element={<Private><Notifications /></Private>} />
            <Route path="/profile" element={<Private><Profile /></Private>} />
            <Route path="/admin" element={<Private><Admin /></Private>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster position="top-center" richColors />
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}

export default App;
