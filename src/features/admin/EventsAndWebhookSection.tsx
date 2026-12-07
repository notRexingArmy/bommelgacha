import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Calendar, Clock, Flame, Plus, Save, Send, Trash2, Zap } from "lucide-react";
import { liveEventService } from "@/services/liveEventService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, LiveEventAccent, LiveEventRecord } from "@/types/domain";
import { formatGermanCet, isoToGermanCetFields, parseGermanCetToIso } from "./cetDateUtils";

function parseMultiplier(raw: string): number {
  const normalized = raw.trim().replace(",", ".");
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(10, Math.round(n * 100) / 100);
}

function tryParseCetIso(dateStr: string, timeStr: string): string | null {
  try {
    return parseGermanCetToIso(dateStr, timeStr);
  } catch {
    return null;
  }
}

function isoToNativeDateInput(iso: string | null): string {
  if (!iso) return "";
  const f = isoToGermanCetFields(iso);
  const [dd, mm, yyyy] = f.date.split(".");
  return dd && mm && yyyy ? `${yyyy}-${mm}-${dd}` : "";
}

function formatEventDuration(startIso: string | null, endIso: string | null): { valid: boolean; text: string } | null {
  if (!startIso || !endIso) return null;
  const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return { valid: false, text: "End time must be after start time" };
  }
  const totalMinutes = Math.round(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return { valid: true, text: `Duration: ${parts.join(" ")}` };
}

export function EventsAndWebhookSection({ catalog }: { catalog: CatalogSnapshot }) {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const eventsQuery = useQuery({
    queryKey: ["admin-live-events"],
    queryFn: () => liveEventService.adminListEvents(),
  });

  const webhookQuery = useQuery({
    queryKey: ["admin-discord-webhook"],
    queryFn: () => liveEventService.adminGetDiscordWebhook(),
  });

  const autoEventQuery = useQuery({
    queryKey: ["auto-event-status"],
    queryFn: () => liveEventService.getAutoEventStatus(),
  });

  const initialStart = isoToGermanCetFields(new Date().toISOString());
  const initialEnd = isoToGermanCetFields(new Date(Date.now() + 48 * 3600_000).toISOString());

  const [editId, setEditId] = useState<string | null>(null);
  const [titleDe, setTitleDe] = useState("2× HOLO Wochenende");
  const [titleEn, setTitleEn] = useState("2× HOLO Weekend");
  const [descDe, setDescDe] = useState("Doppelte Chance auf Holo-Karten in allen Packs!");
  const [descEn, setDescEn] = useState("Double chance to pull Holo cards in all packs!");
  const [accent, setAccent] = useState<LiveEventAccent>("fuchsia");
  const [holoMult, setHoloMult] = useState("2");
  const [bommelMult, setBommelMult] = useState("1");
  const [dismantleMult, setDismantleMult] = useState("1");
  const [packRegenMult, setPackRegenMult] = useState("1");
  const [boostRarityId, setBoostRarityId] = useState("");
  const [boostRarityMult, setBoostRarityMult] = useState("2");
  const [startDate, setStartDate] = useState(initialStart.date);
  const [startTime, setStartTime] = useState(initialStart.time);
  const [endDate, setEndDate] = useState(initialEnd.date);
  const [endTime, setEndTime] = useState(initialEnd.time);
  const [isActive, setIsActive] = useState(true);

  const startPickerRef = useRef<HTMLInputElement | null>(null);
  const endPickerRef = useRef<HTMLInputElement | null>(null);

  const [webhookUrl, setWebhookUrl] = useState("");
  const [eventsWebhookUrl, setEventsWebhookUrl] = useState("");
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [minRaritySort, setMinRaritySort] = useState(4);
  const [includeFirstDiscovery, setIncludeFirstDiscovery] = useState(true);
  const [includeBommelFinish, setIncludeBommelFinish] = useState(true);
  const [includeLiveEvents, setIncludeLiveEvents] = useState(true);

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoIntervalHours, setAutoIntervalHours] = useState("6");
  const [autoDurationMinutes, setAutoDurationMinutes] = useState("60");

  useEffect(() => {
    if (!webhookQuery.data) return;
    setWebhookUrl(webhookQuery.data.webhook_url ?? "");
    setEventsWebhookUrl(webhookQuery.data.events_webhook_url ?? "");
    setWebhookEnabled(Boolean(webhookQuery.data.enabled));
    setMinRaritySort(webhookQuery.data.min_rarity_sort ?? 4);
    setIncludeFirstDiscovery(webhookQuery.data.include_first_discovery !== false);
    setIncludeBommelFinish(webhookQuery.data.include_bommel_finish !== false);
    setIncludeLiveEvents(webhookQuery.data.include_live_events !== false);
  }, [webhookQuery.data]);

  useEffect(() => {
    if (!autoEventQuery.data) return;
    setAutoEnabled(Boolean(autoEventQuery.data.enabled));
    setAutoIntervalHours(String(autoEventQuery.data.interval_hours || 6));
    setAutoDurationMinutes(String(autoEventQuery.data.duration_minutes || 60));
  }, [autoEventQuery.data]);

  const setStartFromIso = (iso: string) => {
    const f = isoToGermanCetFields(iso);
    setStartDate(f.date);
    setStartTime(f.time);
  };

  const setEndFromIso = (iso: string) => {
    const f = isoToGermanCetFields(iso);
    setEndDate(f.date);
    setEndTime(f.time);
  };

  const setEndOffsetHours = (hours: number) => {
    const baseIso = tryParseCetIso(startDate, startTime) ?? new Date().toISOString();
    const targetIso = new Date(new Date(baseIso).getTime() + hours * 3600_000).toISOString();
    setEndFromIso(targetIso);
  };

  const applyPreset = (preset: "holo" | "bommel" | "dismantle" | "regen") => {
    setEditId(null);
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 48 * 3600_000).toISOString();
    setStartFromIso(nowIso);
    setEndFromIso(endIso);
    setBoostRarityId("");
    setBoostRarityMult("2");
    setIsActive(true);
    if (preset === "holo") {
      setTitleDe("2× HOLO Wochenende");
      setTitleEn("2× HOLO Weekend");
      setDescDe("Doppelte Chance auf Holo-Karten in jedem Pack!");
      setDescEn("Double Holo upgrade chance on every pulled card!");
      setAccent("fuchsia");
      setHoloMult("2");
      setBommelMult("1");
      setDismantleMult("1");
      setPackRegenMult("1");
    } else if (preset === "bommel") {
      setTitleDe("2× BOMMEL Wahnsinn");
      setTitleEn("2× BOMMEL Madness");
      setDescDe("Doppelte Chance auf Bommel-Finish-Upgrades!");
      setDescEn("Double chance for Bommel finish upgrades!");
      setAccent("cyan");
      setHoloMult("1");
      setBommelMult("2");
      setDismantleMult("1");
      setPackRegenMult("1");
    } else if (preset === "dismantle") {
      setTitleDe("+50% Zerlege-Rush");
      setTitleEn("+50% Dismantle Rush");
      setDescDe("Erhalte 50% mehr BommelCoins beim Zerlegen von Karten!");
      setDescEn("Earn 50% extra BommelCoins when dismantling cards!");
      setAccent("amber");
      setHoloMult("1");
      setBommelMult("1");
      setDismantleMult("1.5");
      setPackRegenMult("1");
    } else {
      setTitleDe("2× Pack-Regeneration");
      setTitleEn("2× Pack Regen Event");
      setDescDe("Packs regenerieren doppelt so schnell!");
      setDescEn("Free packs regenerate twice as fast!");
      setAccent("emerald");
      setHoloMult("1");
      setBommelMult("1");
      setDismantleMult("1");
      setPackRegenMult("2");
    }
  };

  const loadForEdit = (ev: LiveEventRecord) => {
    setEditId(ev.id);
    setTitleDe(ev.title_de);
    setTitleEn(ev.title_en);
    setDescDe(ev.description_de);
    setDescEn(ev.description_en);
    setAccent(ev.accent_color);
    setHoloMult(String(Number(ev.holo_multiplier)));
    setBommelMult(String(Number(ev.bommel_multiplier)));
    setDismantleMult(String(Number(ev.dismantle_multiplier)));
    setPackRegenMult(String(Number(ev.pack_regen_multiplier)));
    setBoostRarityId(ev.boost_rarity_id ?? "");
    setBoostRarityMult(String(Number(ev.boost_rarity_multiplier ?? 2)));
    setStartFromIso(ev.starts_at);
    setEndFromIso(ev.ends_at);
    setIsActive(ev.is_active !== false);
  };

  const parsedStartIso = tryParseCetIso(startDate, startTime);
  const parsedEndIso = tryParseCetIso(endDate, endTime);

  const saveEventMutation = useMutation({
    mutationFn: async () => {
      const startsIso = parseGermanCetToIso(startDate, startTime);
      const endsIso = parseGermanCetToIso(endDate, endTime);
      if (!startsIso || !endsIso) {
        throw new Error("Both start and end date/time are required");
      }
      if (new Date(endsIso).getTime() <= new Date(startsIso).getTime()) {
        throw new Error("End time must be after start time");
      }
      return liveEventService.adminUpsertEvent({
        id: editId,
        title_de: titleDe,
        title_en: titleEn,
        description_de: descDe,
        description_en: descEn,
        accent_color: accent,
        holo_multiplier: parseMultiplier(holoMult),
        bommel_multiplier: parseMultiplier(bommelMult),
        dismantle_multiplier: parseMultiplier(dismantleMult),
        pack_regen_multiplier: parseMultiplier(packRegenMult),
        boost_rarity_id: boostRarityId || null,
        boost_rarity_multiplier: boostRarityId ? parseMultiplier(boostRarityMult) : 1,
        starts_at: startsIso,
        ends_at: endsIso,
        is_active: isActive,
      });
    },
    onSuccess: () => {
      setEditId(null);
      pushToast("Live Event saved!", "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save event", "error"),
  });

  const deleteEventMutation = useMutation({
    mutationFn: (id: string) => liveEventService.adminDeleteEvent(id),
    onSuccess: () => {
      pushToast("Live Event deleted", "info");
      void queryClient.invalidateQueries({ queryKey: ["admin-live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
    },
  });

  const saveWebhookMutation = useMutation({
    mutationFn: () =>
      liveEventService.adminSaveDiscordWebhook({
        webhook_url: webhookUrl,
        enabled: webhookEnabled,
        min_rarity_sort: minRaritySort,
        include_first_discovery: includeFirstDiscovery,
        include_bommel_finish: includeBommelFinish,
        include_live_events: includeLiveEvents,
        events_webhook_url: eventsWebhookUrl,
      }),
    onSuccess: () => {
      pushToast("Discord webhook settings saved!", "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-discord-webhook"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save webhook", "error"),
  });

  const saveAutoEventMutation = useMutation({
    mutationFn: () =>
      liveEventService.adminSaveAutoEventConfig({
        enabled: autoEnabled,
        interval_hours: Math.max(1, Math.min(168, Math.round(Number(autoIntervalHours) || 6))),
        duration_minutes: Math.max(5, Math.min(1440, Math.round(Number(autoDurationMinutes) || 60))),
      }),
    onSuccess: () => {
      pushToast("Automated event schedule saved!", "success");
      void queryClient.invalidateQueries({ queryKey: ["auto-event-status"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to save auto event settings", "error"),
  });

  const triggerAutoNowMutation = useMutation({
    mutationFn: () => liveEventService.adminTriggerAutoEventNow(),
    onSuccess: () => {
      pushToast("Random auto event triggered!", "success");
      void queryClient.invalidateQueries({ queryKey: ["admin-live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["auto-event-status"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed to trigger auto event", "error"),
  });

  const testWebhookMutation = useMutation({
    mutationFn: (kind: "rare_pull" | "event") => liveEventService.adminTestDiscordWebhook(kind),
    onSuccess: (_data, kind) =>
      pushToast(
        kind === "event"
          ? "Live Event test message dispatched to Discord!"
          : "Rare Pull test message dispatched to Discord!",
        "success",
      ),
    onError: (err) => pushToast(err instanceof Error ? err.message : "Webhook test failed", "error"),
  });

  const sortedRarities = [...catalog.rarities].sort((a, b) => a.sort_order - b.sort_order);

  const openPicker = (ref: React.RefObject<HTMLInputElement | null>) => {
    const el = ref.current;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
        return;
      } catch {
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="space-y-6 text-xs">
      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-extrabold text-white">Live Events</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset("holo")}
              className="rounded-lg border border-fuchsia-400/35 bg-fuchsia-500/15 px-2.5 py-1 font-bold text-fuchsia-200 hover:bg-fuchsia-500/25"
            >
              2× HOLO
            </button>
            <button
              type="button"
              onClick={() => applyPreset("bommel")}
              className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              2× BOMMEL
            </button>
            <button
              type="button"
              onClick={() => applyPreset("dismantle")}
              className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200 hover:bg-amber-500/25"
            >
              +50% Dismantle
            </button>
            <button
              type="button"
              onClick={() => applyPreset("regen")}
              className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              2× Pack Speed
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-slate-400">Title (EN)</span>
            <input
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Title (DE)</span>
            <input
              value={titleDe}
              onChange={(e) => setTitleDe(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Description (EN)</span>
            <input
              value={descEn}
              onChange={(e) => setDescEn(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Description (DE)</span>
            <input
              value={descDe}
              onChange={(e) => setDescDe(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <label className="space-y-1">
            <span className="text-slate-400">Holo Mult (1–10)</span>
            <input
              type="text"
              inputMode="decimal"
              value={holoMult}
              onChange={(e) => setHoloMult(e.target.value)}
              placeholder="2"
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Bommel Mult (1–10)</span>
            <input
              type="text"
              inputMode="decimal"
              value={bommelMult}
              onChange={(e) => setBommelMult(e.target.value)}
              placeholder="1"
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Dismantle Mult (1–10)</span>
            <input
              type="text"
              inputMode="decimal"
              value={dismantleMult}
              onChange={(e) => setDismantleMult(e.target.value)}
              placeholder="1"
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Pack Speed Mult (1–10)</span>
            <input
              type="text"
              inputMode="decimal"
              value={packRegenMult}
              onChange={(e) => setPackRegenMult(e.target.value)}
              placeholder="1"
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Banner Color</span>
            <select
              value={accent}
              onChange={(e) => setAccent(e.target.value as LiveEventAccent)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 text-white"
            >
              <option value="amber">Amber</option>
              <option value="fuchsia">Fuchsia</option>
              <option value="cyan">Cyan</option>
              <option value="emerald">Emerald</option>
              <option value="rose">Rose</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-slate-400">Boost Specific Rarity (Manual: Any · Auto: Thumbnails–Mythical)</span>
            <select
              value={boostRarityId}
              onChange={(e) => setBoostRarityId(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 text-white"
            >
              <option value="">None</option>
              {sortedRarities
                .filter((r) => r.is_active)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name_en} ({r.name_de})
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Rarity Boost Mult (1–10)</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={!boostRarityId}
              value={boostRarityMult}
              onChange={(e) => setBoostRarityMult(e.target.value)}
              placeholder="2"
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white disabled:opacity-45"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-surface-950/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">Starts At (CET)</span>
              <button
                type="button"
                onClick={() => setStartFromIso(new Date().toISOString())}
                className="rounded-md border border-white/10 bg-surface-800 px-2 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-surface-700"
              >
                Now
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                placeholder="DD.MM.YYYY"
                aria-label="Start date"
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
              />
              <input
                type="text"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="HH:mm"
                aria-label="Start time"
                className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
              />
              <div className="relative">
                <button
                  type="button"
                  title="Pick date from calendar"
                  onClick={() => openPicker(startPickerRef)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
                >
                  <Calendar className="h-4 w-4" />
                </button>
                <input
                  ref={startPickerRef}
                  type="date"
                  tabIndex={-1}
                  value={isoToNativeDateInput(parsedStartIso)}
                  onChange={(e) => {
                    const [yyyy, mm, dd] = e.target.value.split("-");
                    if (yyyy && mm && dd) setStartDate(`${dd}.${mm}.${yyyy}`);
                  }}
                  className="pointer-events-none absolute inset-0 opacity-0"
                />
              </div>
            </div>
            <p className={`text-[10px] ${parsedStartIso ? "text-slate-400" : "text-rose-400"}`}>
              {parsedStartIso
                ? `Parsed: ${formatGermanCet(parsedStartIso)} CET`
                : "Use DD.MM.YYYY (or DD/MM/YYYY) + HH:mm"}
            </p>
          </div>

          <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-surface-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-300">Ends At (CET)</span>
              <div className="flex items-center gap-1">
                {[
                  { label: "+6h", h: 6 },
                  { label: "+24h", h: 24 },
                  { label: "+48h", h: 48 },
                  { label: "+7d", h: 168 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setEndOffsetHours(opt.h)}
                    className="rounded-md border border-white/10 bg-surface-800 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-surface-700 hover:text-white"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                placeholder="DD.MM.YYYY"
                aria-label="End date"
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
              />
              <input
                type="text"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                placeholder="HH:mm"
                aria-label="End time"
                className="w-24 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-white"
              />
              <div className="relative">
                <button
                  type="button"
                  title="Pick date from calendar"
                  onClick={() => openPicker(endPickerRef)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
                >
                  <Calendar className="h-4 w-4" />
                </button>
                <input
                  ref={endPickerRef}
                  type="date"
                  tabIndex={-1}
                  value={isoToNativeDateInput(parsedEndIso)}
                  onChange={(e) => {
                    const [yyyy, mm, dd] = e.target.value.split("-");
                    if (yyyy && mm && dd) setEndDate(`${dd}.${mm}.${yyyy}`);
                  }}
                  className="pointer-events-none absolute inset-0 opacity-0"
                />
              </div>
            </div>
            <p className={`text-[10px] ${parsedEndIso ? "text-slate-400" : "text-rose-400"}`}>
              {parsedEndIso
                ? `Parsed: ${formatGermanCet(parsedEndIso)} CET`
                : "Use DD.MM.YYYY (or DD/MM/YYYY) + HH:mm"}
            </p>
          </div>
        </div>

        {(() => {
          const dur = formatEventDuration(parsedStartIso, parsedEndIso);
          return (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                <span className="font-bold">Event Active</span>
              </label>
              {dur && (
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                    dur.valid
                      ? "border-amber-400/30 bg-amber-500/10 text-amber-200"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  {dur.text}
                </span>
              )}
            </div>
          );
        })()}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saveEventMutation.isPending}
            onClick={() => saveEventMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-amber-400"
          >
            {editId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {editId ? "Update Event" : "Publish Event"}
          </button>
          {editId && (
            <button
              type="button"
              onClick={() => setEditId(null)}
              className="rounded-xl border border-white/10 bg-surface-800 px-3 py-2 font-semibold text-slate-300"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="space-y-2 border-t border-white/[0.06] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-300">
              {language === "de" ? "Event-Log (letzte 48 Stunden)" : "Event Log (Last 48 Hours)"}
            </h3>
            <span className="text-[11px] text-slate-500">
              {language === "de"
                ? "Abgelaufene Events > 48h werden automatisch entfernt."
                : "Expired events older than 48h are automatically pruned."}
            </span>
          </div>
          {(() => {
            const cutoffMs = Date.now() - 48 * 3600_000;
            const visibleEvents = (eventsQuery.data ?? []).filter(
              (ev) => new Date(ev.ends_at).getTime() >= cutoffMs,
            );
            if (visibleEvents.length === 0) {
              return (
                <p className="text-slate-500">
                  {language === "de"
                    ? "Keine Events in den letzten 48 Stunden."
                    : "No events in the last 48 hours."}
                </p>
              );
            }
            return visibleEvents.map((ev) => {
              const liveNow =
                ev.is_active !== false &&
                new Date(ev.starts_at).getTime() <= Date.now() &&
                new Date(ev.ends_at).getTime() > Date.now();
              return (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-950/70 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-black ${
                          liveNow
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-white/10 text-slate-400"
                        }`}
                      >
                        {liveNow ? "LIVE" : ev.is_active ? "SCHEDULED / ENDED" : "DISABLED"}
                      </span>
                      <span className="font-bold text-white">
                        {language === "de" ? ev.title_de : ev.title_en}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Holo {ev.holo_multiplier}× · Bommel {ev.bommel_multiplier}× · Dismantle{" "}
                      {ev.dismantle_multiplier}× · Pack Speed {ev.pack_regen_multiplier}×
                      {ev.boost_rarity_id && Number(ev.boost_rarity_multiplier ?? 1) > 1
                        ? ` · ${ev.boost_rarity_multiplier}× ${
                            sortedRarities.find((r) => r.id === ev.boost_rarity_id)?.name_en ?? "Rarity"
                          }`
                        : ""}{" "}
                      · {formatGermanCet(ev.starts_at)} → {formatGermanCet(ev.ends_at)} CET
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => loadForEdit(ev)}
                      className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEventMutation.mutate(ev.id)}
                      className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-cyan-400" />
            <h2 className="text-base font-extrabold text-white">Automated Event Scheduler</h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-black uppercase ${
              autoEventQuery.data?.enabled
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-white/10 text-slate-400"
            }`}
          >
            {autoEventQuery.data?.enabled ? "ENABLED" : "DISABLED"}
          </span>
        </div>

        <p className="text-[11px] text-slate-400">
          Automatically starts a random 2× Holo, 2× Bommel, 2× Pack Speed, +50% Dismantle, or 2× Rarity (Thumbnails–Mythical) event on schedule and notifies the Discord webhook if enabled.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-surface-950 px-3 py-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              className="h-4 w-4 accent-cyan-500"
            />
            <span className="font-bold">Enable Auto Events</span>
          </label>

          <label className="space-y-1">
            <span className="text-slate-400">Trigger Every (Hours)</span>
            <input
              type="number"
              min={1}
              max={168}
              value={autoIntervalHours}
              onChange={(e) => setAutoIntervalHours(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-400">Event Duration (Minutes)</span>
            <input
              type="number"
              min={5}
              max={1440}
              value={autoDurationMinutes}
              onChange={(e) => setAutoDurationMinutes(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/[0.06] bg-surface-950/70 p-3 text-[11px] sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-slate-400">Next Event:</span>
            <strong className="font-mono text-white">
              {autoEventQuery.data?.enabled && autoEventQuery.data?.next_trigger_at
                ? `${formatGermanCet(autoEventQuery.data.next_trigger_at)} CET`
                : "Not scheduled"}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-400">Last Auto Event:</span>
            <strong className="font-mono text-slate-200">
              {autoEventQuery.data?.last_triggered_at
                ? `${formatGermanCet(autoEventQuery.data.last_triggered_at)} CET`
                : "Never"}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saveAutoEventMutation.isPending}
            onClick={() => saveAutoEventMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-cyan-400"
          >
            <Save className="h-3.5 w-3.5" />
            Save Auto Schedule
          </button>
          <button
            type="button"
            disabled={triggerAutoNowMutation.isPending}
            onClick={() => triggerAutoNowMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Zap className="h-3.5 w-3.5" />
            Trigger Random Event Now
          </button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-indigo-400" />
          <h2 className="text-base font-extrabold text-white">Discord Rare Pulls &amp; Events Webhook</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-slate-400">Main Discord Webhook URL</span>
            <input
              type="password"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Events Webhook URL (optional, defaults to Main)</span>
            <input
              type="password"
              value={eventsWebhookUrl}
              onChange={(e) => setEventsWebhookUrl(e.target.value)}
              placeholder="Leave empty to use Main Webhook URL"
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-slate-400">Minimum Rarity to Post</span>
            <select
              value={minRaritySort}
              onChange={(e) => setMinRaritySort(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            >
              {sortedRarities.map((r) => (
                <option key={r.id} value={r.sort_order}>
                  {r.name_en} & rarer (sort ≤ {r.sort_order})
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-2 pt-2">
            <label className="flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={webhookEnabled}
                onChange={(e) => setWebhookEnabled(e.target.checked)}
                className="h-4 w-4 accent-indigo-500"
              />
              <span className="font-bold">Enable Discord Webhook</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={includeFirstDiscovery}
                onChange={(e) => setIncludeFirstDiscovery(e.target.checked)}
                className="h-4 w-4 accent-fuchsia-500"
              />
              <span>Always post Secret Card First Discoveries</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={includeBommelFinish}
                onChange={(e) => setIncludeBommelFinish(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              <span>Always post Bommel-finish rare pulls</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={includeLiveEvents}
                onChange={(e) => setIncludeLiveEvents(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <span>Announce Live Events (manual &amp; auto)</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saveWebhookMutation.isPending}
            onClick={() => saveWebhookMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 font-extrabold text-white hover:bg-indigo-400"
          >
            <Save className="h-3.5 w-3.5" />
            Save Webhook
          </button>
          <button
            type="button"
            disabled={testWebhookMutation.isPending}
            onClick={() => testWebhookMutation.mutate("rare_pull")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Test Rare Pull Webhook
          </button>
          <button
            type="button"
            disabled={testWebhookMutation.isPending}
            onClick={() => testWebhookMutation.mutate("event")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-bold text-slate-200 hover:bg-surface-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Test Event Webhook
          </button>
        </div>
      </section>
    </div>
  );
}
