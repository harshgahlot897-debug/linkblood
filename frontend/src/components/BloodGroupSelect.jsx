import React from "react";
import { BLOOD_GROUPS } from "../lib/api";

export default function BloodGroupSelect({ value, onChange, testPrefix = "bg" }) {
  return (
    <div className="grid grid-cols-4 gap-2" data-testid={`${testPrefix}-blood-group-select`}>
      {BLOOD_GROUPS.map((bg) => {
        const active = value === bg;
        return (
          <button
            type="button"
            key={bg}
            onClick={() => onChange(bg)}
            data-testid={`${testPrefix}-bg-${bg}`}
            className={`h-12 rounded-md border-2 font-bold text-base transition-all ${active ? "bg-rose-600 text-white border-rose-600 shadow" : "bg-white text-slate-800 border-slate-200 hover:border-rose-400"}`}
          >
            {bg}
          </button>
        );
      })}
    </div>
  );
}
