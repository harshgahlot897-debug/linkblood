import React from "react";
import { STATUS_STEPS, STATUS_LABEL } from "../lib/api";
import { Check } from "lucide-react";

export default function StatusTracker({ status }) {
  if (status === "cancelled") {
    return <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-slate-600 font-medium">Request cancelled</div>;
  }
  const currentIdx = STATUS_STEPS.indexOf(status);
  return (
    <div className="flex flex-col gap-5 border-l-2 border-slate-200 ml-3 pl-6 relative" data-testid="status-tracker">
      {STATUS_STEPS.map((s, idx) => {
        const done = idx < currentIdx;
        const active = idx === currentIdx;
        const pending = idx > currentIdx;
        return (
          <div key={s} className="relative">
            <div className={`absolute w-5 h-5 rounded-full -left-[33px] top-0 flex items-center justify-center ring-4 ring-white
              ${done ? "bg-green-500" : active ? "bg-rose-600" : "bg-slate-200"}
            `}>
              {done && <Check size={12} className="text-white" />}
            </div>
            <div className={`${active ? "font-bold text-slate-900" : done ? "text-slate-700" : "text-slate-400"}`} data-testid={`status-step-${s}`}>
              {STATUS_LABEL[s]}
            </div>
          </div>
        );
      })}
    </div>
  );
}
