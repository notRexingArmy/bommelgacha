import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BarChart3,
  Bug,
  ChevronDown,
  Inbox,
  PackagePlus,
  Palette,
  ScrollText,
  Shield,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { useCatalog } from "@/hooks/useCatalog";
import { useClickOutside } from "@/hooks/useClickOutside";
import { cardRequestService } from "@/services/cardRequestService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { ApprovalsSection } from "./ApprovalsSection";
import { BadgeCreatorSection } from "./BadgeCreatorSection";
import { BulkImporterSection } from "./BulkImporterSection";
import { CardEventsSection } from "./CardEventsSection";
import { CardRequestsSection } from "./CardRequestsSection";
import { CardStudioSection } from "./CardStudioSection";
import { DebugSection } from "./DebugSection";
import { EconomyDashboardSection } from "./EconomyDashboardSection";
import { EventsAndWebhookSection } from "./EventsAndWebhookSection";
import { HelperCatalogBrowser } from "./HelperCatalogBrowser";
import { LogsCodesReportsSection } from "./LogsCodesReportsSection";
import { RarityFinishManager } from "./RarityFinishManager";
import { TradeInspectorSection } from "./TradeInspectorSection";
import { UserModerationSection } from "./UserModerationSection";

type AdminSection = "approvals" | "requests" | "catalog" | "bulk" | "users" | "trades" | "economy" | "events" | "logs" | "debug";

export function AdminPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const catalogQuery = useCatalog();
  const isHelperOnly = profile.role === "helper";
  const [section, setSection] = useState<AdminSection>("requests");
  const [catalogMode, setCatalogMode] = useState<"studio" | "tiers" | "badges" | "events">("studio");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useClickOutside(moreRef, moreOpen, () => setMoreOpen(false));

  const requestsQuery = useQuery({
    queryKey: ["admin-card-requests"],
    queryFn: () => cardRequestService.listAllRequests(),
    staleTime: 1000 * 20,
  });

  if (catalogQuery.error || !catalogQuery.data) {
    return (
      <PageLoadState
        context="ADMIN_LOAD"
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }
  const catalog = catalogQuery.data;
  const pendingRequestCount = (requestsQuery.data ?? []).filter((r) => r.status === "pending").length;

  if (isHelperOnly) {
    const helperSection = section === "economy" || section === "catalog" ? section : "requests";
    const helperTabs: Array<{ id: "requests" | "catalog" | "economy"; label: string; badge?: number }> = [
      {
        id: "requests",
        label: language === "de" ? "Kartenvorschläge" : "Card Requests",
        badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
      },
      {
        id: "catalog",
        label: language === "de" ? "Karten-Suche" : "Card Lookup",
      },
      { id: "economy", label: t("admin.tabEconomy") },
    ];

    return (
      <div className="w-full space-y-5 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 text-cyan-400" />
            <h1 className="text-3xl font-black tracking-tight text-white">
              {language === "de" ? "Helfer-Panel" : "Helper Panel"}
            </h1>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {helperTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  helperSection === tab.id
                    ? "border-cyan-400/60 bg-cyan-500/15 text-cyan-200"
                    : "border-white/10 bg-surface-900 text-slate-400 hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-surface-950">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {helperSection === "requests" ? (
          <CardRequestsSection catalog={catalog} isAdmin={false} currentUserId={profile.id} />
        ) : helperSection === "catalog" ? (
          <HelperCatalogBrowser catalog={catalog} />
        ) : (
          <EconomyDashboardSection catalog={catalog} isAdmin={false} />
        )}
      </div>
    );
  }

  const primaryTabs: Array<{
    id: AdminSection;
    label: string;
    icon: typeof Inbox;
    badge?: number;
  }> = [
    { id: "approvals", label: t("admin.tabApprovals"), icon: UserCheck },
    {
      id: "requests",
      label: language === "de" ? "Kartenvorschläge" : "Card Requests",
      icon: Inbox,
      badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
    },
    { id: "catalog", label: `${t("admin.tabStudio")} & Tiers`, icon: Palette },
    { id: "users", label: t("admin.tabUsers"), icon: Users },
    { id: "economy", label: t("admin.tabEconomy"), icon: BarChart3 },
  ];

  const rareToolTabs: Array<{
    id: AdminSection;
    label: string;
    icon: typeof Bug;
  }> = [
    { id: "events", label: language === "de" ? "Live Events & Discord" : "Live Events & Discord", icon: Sparkles },
    { id: "bulk", label: t("admin.tabBulk"), icon: PackagePlus },
    { id: "trades", label: t("admin.tabTrades"), icon: ArrowLeftRight },
    { id: "logs", label: t("admin.tabLogs"), icon: ScrollText },
    { id: "debug", label: t("admin.tabDebug"), icon: Bug },
  ];

  const activeRareTool = rareToolTabs.find((tItem) => tItem.id === section) ?? null;

  return (
    <div className="w-full space-y-5 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-surface-900/80 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-400">
            <Shield className="h-5 w-5" />
          </span>
          <h1 className="text-xl font-black tracking-tight text-white">{t("admin.title")}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setSection(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-surface-950/70 text-slate-300 hover:border-white/20 hover:text-white"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-amber-300" : "text-slate-400"}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-surface-950">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                activeRareTool || moreOpen
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-surface-950/70 text-slate-400 hover:border-white/20 hover:text-white"
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>
                {activeRareTool
                  ? activeRareTool.label
                  : language === "de"
                    ? "Weitere Tools"
                    : "More Tools"}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`}
              />
            </button>

            {moreOpen && (
              <div className="absolute left-0 z-50 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-[#181920] p-1.5 shadow-2xl sm:left-auto sm:right-0">
                <p className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  {language === "de" ? "Selten genutzte Tools" : "Utility & Rarely Used"}
                </p>
                {rareToolTabs.map((tool) => {
                  const Icon = tool.icon;
                  const active = section === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        setSection(tool.id);
                        setMoreOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                        active
                          ? "bg-amber-500/15 text-amber-200"
                          : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? "text-amber-300" : "text-slate-400"}`} />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {section === "approvals" && <ApprovalsSection />}
      {section === "requests" && <CardRequestsSection catalog={catalog} isAdmin currentUserId={profile.id} />}

      {section === "catalog" && (
        <div className="space-y-4">
          <div className="inline-flex rounded-xl border border-white/10 bg-surface-900 p-1 text-xs">
            <button
              type="button"
              onClick={() => setCatalogMode("studio")}
              className={`rounded-lg px-3.5 py-1.5 font-bold ${
                catalogMode === "studio" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {t("admin.tabStudio")}
            </button>
            <button
              type="button"
              onClick={() => setCatalogMode("tiers")}
              className={`rounded-lg px-3.5 py-1.5 font-bold ${
                catalogMode === "tiers" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {t("admin.tabRarities")}
            </button>
            <button
              type="button"
              onClick={() => setCatalogMode("badges")}
              className={`rounded-lg px-3.5 py-1.5 font-bold ${
                catalogMode === "badges" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {language === "de" ? "Abzeichen" : "Badges"}
            </button>
            <button
              type="button"
              onClick={() => setCatalogMode("events")}
              className={`rounded-lg px-3.5 py-1.5 font-bold ${
                catalogMode === "events" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {language === "de" ? "Karten-Events" : "Card Events"}
            </button>
          </div>
          {catalogMode === "studio" ? (
            <CardStudioSection catalog={catalog} />
          ) : catalogMode === "tiers" ? (
            <RarityFinishManager catalog={catalog} />
          ) : catalogMode === "badges" ? (
            <BadgeCreatorSection />
          ) : (
            <CardEventsSection catalog={catalog} />
          )}
        </div>
      )}

      {section === "events" && <EventsAndWebhookSection catalog={catalog} />}
      {section === "bulk" && <BulkImporterSection catalog={catalog} />}
      {section === "users" && <UserModerationSection catalog={catalog} />}
      {section === "trades" && <TradeInspectorSection catalog={catalog} />}
      {section === "economy" && <EconomyDashboardSection catalog={catalog} isAdmin />}
      {section === "logs" && <LogsCodesReportsSection />}
      {section === "debug" && <DebugSection profile={profile} catalog={catalog} />}
    </div>
  );
}
