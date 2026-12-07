import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Flame, Sparkles, Zap } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { liveEventService } from "@/services/liveEventService";
import { useUiStore } from "@/stores/uiStore";
import type { LiveEventAccent } from "@/types/domain";

const ACCENT_STYLES: Record<LiveEventAccent, { wrap: string; pill: string; icon: string }> = {
  amber: {
    wrap: "border-amber-400/45 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/10",
    pill: "border-amber-300/40 bg-amber-400/20 text-amber-100",
    icon: "text-amber-300",
  },
  fuchsia: {
    wrap: "border-fuchsia-400/45 bg-gradient-to-r from-fuchsia-600/20 via-purple-500/15 to-pink-500/15",
    pill: "border-fuchsia-300/40 bg-fuchsia-400/20 text-fuchsia-100",
    icon: "text-fuchsia-300",
  },
  cyan: {
    wrap: "border-cyan-400/45 bg-gradient-to-r from-cyan-500/20 via-sky-500/15 to-indigo-500/15",
    pill: "border-cyan-300/40 bg-cyan-400/20 text-cyan-100",
    icon: "text-cyan-300",
  },
  emerald: {
    wrap: "border-emerald-400/45 bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-cyan-500/10",
    pill: "border-emerald-300/40 bg-emerald-400/20 text-emerald-100",
    icon: "text-emerald-300",
  },
  rose: {
    wrap: "border-rose-400/45 bg-gradient-to-r from-rose-500/20 via-orange-500/15 to-amber-500/15",
    pill: "border-rose-300/40 bg-rose-400/20 text-rose-100",
    icon: "text-rose-300",
  },
};

function formatRemaining(endsIso: string, lang: "de" | "en"): string {
  const diffMs = Math.max(0, new Date(endsIso).getTime() - Date.now());
  const mins = Math.floor(diffMs / 60000);
  const days = Math.floor(mins / (60 * 24));
  const hrs = Math.floor((mins % (60 * 24)) / 60);
  const remMins = mins % 60;
  if (days > 0) return lang === "de" ? `Endet in ${days}T ${hrs}Std` : `Ends in ${days}d ${hrs}h`;
  if (hrs > 0) return lang === "de" ? `Endet in ${hrs}Std ${remMins}Min` : `Ends in ${hrs}h ${remMins}m`;
  return lang === "de" ? `Endet in ${remMins}Min` : `Ends in ${remMins}m`;
}

export function ActiveEventBanner() {
  const language = useUiStore((s) => s.language);
  const queryClient = useQueryClient();
  const catalogQuery = useCatalog();
  const eventsQuery = useQuery({
    queryKey: ["live-events"],
    queryFn: () => liveEventService.listActiveEvents(),
    staleTime: 1000 * 30,
  });

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const rawEvents = eventsQuery.data ?? [];
  const events = rawEvents.filter((ev) => new Date(ev.ends_at).getTime() > nowMs);

  useEffect(() => {
    if (events.length === 0) return;
    const earliestEnd = Math.min(...events.map((ev) => new Date(ev.ends_at).getTime()));
    const delayMs = Math.max(100, earliestEnd - Date.now() + 150);
    if (delayMs > 86_400_000) return;
    const id = window.setTimeout(() => {
      setNowMs(Date.now());
      void queryClient.invalidateQueries({ queryKey: ["live-events"] });
      void queryClient.invalidateQueries({ queryKey: ["pack-status"] });
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [events, queryClient]);

  if (events.length === 0) return null;
  const rarityById = new Map((catalogQuery.data?.rarities ?? []).map((r) => [r.id, r]));

  return (
    <div className="space-y-2.5">
      {events.map((ev) => {
        const style = ACCENT_STYLES[ev.accent_color] ?? ACCENT_STYLES.amber;
        const badges: string[] = [];
        if (Number(ev.holo_multiplier) > 1) badges.push(`${Number(ev.holo_multiplier)}× HOLO`);
        if (Number(ev.bommel_multiplier) > 1) badges.push(`${Number(ev.bommel_multiplier)}× BOMMEL`);
        if (ev.boost_rarity_id && Number(ev.boost_rarity_multiplier ?? 1) > 1) {
          const boostR = rarityById.get(ev.boost_rarity_id);
          if (boostR) {
            badges.push(
              `${Number(ev.boost_rarity_multiplier)}× ${language === "de" ? boostR.name_de : boostR.name_en}`,
            );
          }
        }
        if (Number(ev.dismantle_multiplier) > 1) {
          const pct = Math.round((Number(ev.dismantle_multiplier) - 1) * 100);
          badges.push(language === "de" ? `+${pct}% Zerlege-Coins` : `+${pct}% Dismantle Coins`);
        }
        if (Number(ev.pack_regen_multiplier) > 1) {
          badges.push(
            language === "de"
              ? `${Number(ev.pack_regen_multiplier)}× Pack-Regen`
              : `${Number(ev.pack_regen_multiplier)}× Pack Speed`,
          );
        }

        return (
          <section
            key={ev.id}
            className={`relative overflow-hidden rounded-2xl border px-4 py-3 shadow-lg sm:px-5 ${style.wrap}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/30 ${style.icon}`}>
                  {Number(ev.holo_multiplier) > 1 || Number(ev.bommel_multiplier) > 1 ? (
                    <Sparkles className="h-5 w-5" />
                  ) : Number(ev.pack_regen_multiplier) > 1 ? (
                    <Zap className="h-5 w-5" />
                  ) : (
                    <Flame className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-white ${
                        ev.is_local_debug ? "border border-fuchsia-300/60 bg-fuchsia-500/45" : "bg-white/15"
                      }`}
                    >
                      {ev.is_local_debug ? "LOCAL DEBUG EVENT" : "LIVE EVENT"}
                    </span>
                    <h2 className="text-sm font-black tracking-tight text-white sm:text-base">
                      {language === "de" ? ev.title_de : ev.title_en}
                    </h2>
                  </div>
                  {(ev.description_de || ev.description_en) && (
                    <p className="mt-0.5 text-xs text-slate-200/90">
                      {language === "de" ? ev.description_de : ev.description_en}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {badges.map((b) => (
                  <span
                    key={b}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-black ${style.pill}`}
                  >
                    {b}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                  <Clock className="h-3 w-3" />
                  {formatRemaining(ev.ends_at, language)}
                </span>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
