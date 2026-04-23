import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("bloodlink_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
export const URGENCIES = [
  { value: "critical", label: "Critical", color: "bg-red-600" },
  { value: "urgent", label: "Urgent", color: "bg-amber-500" },
  { value: "normal", label: "Normal", color: "bg-blue-600" },
];

export const URGENCY_MAP = {
  critical: { label: "Critical", cls: "bg-red-600 text-white" },
  urgent: { label: "Urgent", cls: "bg-amber-500 text-white" },
  normal: { label: "Normal", cls: "bg-blue-600 text-white" },
};

export const STATUS_STEPS = ["requested", "donor_found", "en_route", "completed"];
export const STATUS_LABEL = {
  requested: "Requested",
  donor_found: "Donor Found",
  en_route: "En Route",
  completed: "Completed",
  cancelled: "Cancelled",
};
