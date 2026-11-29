import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";

export const PRESET_SWATCHES = [
  "#facc15",
  "#fb923c",
  "#f87171",
  "#f472b6",
  "#c084fc",
  "#818cf8",
  "#38bdf8",
  "#2dd4bf",
  "#4ade80",
  "#a3e635",
  "#f1f5f9",
];

interface ColorSwatchPickerProps {
  title: string;
  subtitle: string;
  value: string | null;
  onChange: (next: string | null) => void;
}

export function ColorSwatchPicker({ title, subtitle, value, onChange }: ColorSwatchPickerProps) {
  const { t } = useTranslation();
  const isCustom = Boolean(value && !PRESET_SWATCHES.includes(value.toLowerCase()));

  return (
    <div className="space-y-2.5">
      <div>
        <h3 className="text-sm font-extrabold text-white">{title}</h3>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          title={t("customize.defaultOption")}
          className={`flex h-8 w-8 items-center justify-center rounded-full border bg-surface-950 text-slate-300 transition ${
            value === null
              ? "border-amber-400 ring-2 ring-amber-400/40"
              : "border-white/20 hover:border-white/50"
          }`}
        >
          <X className="h-3.5 w-3.5" />
        </button>

        {PRESET_SWATCHES.map((hex) => {
          const active = value?.toLowerCase() === hex;
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex)}
              style={{ backgroundColor: hex }}
              className={`h-8 w-8 rounded-full transition ${
                active
                  ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#14151b]"
                  : "hover:scale-105"
              }`}
            />
          );
        })}

        <label
          title={t("customize.customColor")}
          className={`relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full transition ${
            isCustom
              ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#14151b]"
              : "hover:scale-105"
          }`}
          style={{
            background: isCustom
              ? value ?? undefined
              : "conic-gradient(from 0deg, #f43f5e, #f59e0b, #22c55e, #38bdf8, #a855f7, #f43f5e)",
          }}
        >
          <Plus className="h-4 w-4 text-white drop-shadow" />
          <input
            type="color"
            value={value ?? "#f59e0b"}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}