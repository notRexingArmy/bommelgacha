import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Shield, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCatalog } from "@/hooks/useCatalog";
import { cardRequestService } from "@/services/cardRequestService";
import { useUiStore } from "@/stores/uiStore";
import type { ProfileRecord } from "@/types/domain";
import { ApprovalsSection } from "./ApprovalsSection";
import { BulkImporterSection } from "./BulkImporterSection";
import { CardRequestsSection } from "./CardRequestsSection";
import { CardStudioSection } from "./CardStudioSection";
import { DebugSection } from "./DebugSection";
import { EconomyDashboardSection } from "./EconomyDashboardSection";
import { LogsCodesReportsSection } from "./LogsCodesReportsSection";
import { RarityFinishManager } from "./RarityFinishManager";
import { TradeInspectorSection } from "./TradeInspectorSection";
import { UserModerationSection } from "./UserModerationSection";

type AdminSection = "approvals" | "requests" | "catalog" | "bulk" | "users" | "trades" | "economy" | "logs" | "debug";

export function AdminPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const catalogQuery = useCatalog();
  const isHelperOnly = profile.role === "helper";
  const [section, setSection] = useState<AdminSection>(isHelperOnly ? "requests" : "bulk");
  const [catalogMode, setCatalogMode] = useState<"studio" | "tiers">("studio");

  const requestsQuery = useQuery({
    queryKey: ["admin-card-requests"],
    queryFn: () => cardRequestService.listAllRequests(),
    staleTime: 1000 * 20,
  });

  if (!catalogQuery.data) return <p className="p-6 text-sm text-slate-400">Loading catalog...</p>;
  const catalog = catalogQuery.data;
  const pendingRequestCount = (requestsQuery.data ?? []).filter((r) => r.status === "pending").length;

  if (isHelperOnly) {
    const helperSection = section === "economy" ? "economy" : "requests";
    const helperTabs: Array<{ id: "requests" | "economy"; label: string; badge?: number }> = [
      {
        id: "requests",
        label: language === "de" ? "Kartenvorschläge" : "Card Requests",
        badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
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
        ) : (
          <EconomyDashboardSection catalog={catalog} isAdmin={false} />
        )}
      </div>
    );
  }

  const tabs: Array<{ id: AdminSection; label: string; badge?: number }> = [
    { id: "approvals", label: t("admin.tabApprovals") },
    {
      id: "requests",
      label: language === "de" ? "Kartenvorschläge" : "Card Requests",
      badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
    },
    { id: "catalog", label: `${t("admin.tabStudio")} & Tiers` },
    { id: "bulk", label: t("admin.tabBulk") },
    { id: "users", label: t("admin.tabUsers") },
    { id: "trades", label: t("admin.tabTrades") },
    { id: "economy", label: t("admin.tabEconomy") },
    { id: "logs", label: t("admin.tabLogs") },
    { id: "debug", label: t("admin.tabDebug") },
  ];

  return (
    <div className="w-full space-y-5 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="h-6 w-6 text-amber-400" />
          <h1 className="text-3xl font-black tracking-tight text-white">{t("admin.title")}</h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                section === tab.id
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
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
          </div>
          {catalogMode === "studio" ? (
            <CardStudioSection catalog={catalog} />
          ) : (
            <RarityFinishManager catalog={catalog} />
          )}
        </div>
      )}

      {section === "bulk" && <BulkImporterSection catalog={catalog} />}
      {section === "users" && <UserModerationSection catalog={catalog} />}
      {section === "trades" && <TradeInspectorSection catalog={catalog} />}
      {section === "economy" && <EconomyDashboardSection catalog={catalog} isAdmin />}
      {section === "logs" && <LogsCodesReportsSection />}
      {section === "debug" && <DebugSection profile={profile} />}
    </div>
  );
}
