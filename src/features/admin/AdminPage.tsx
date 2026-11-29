import { useState } from "react";
import { Shield } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCatalog } from "@/hooks/useCatalog";
import type { ProfileRecord } from "@/types/domain";
import { ApprovalsSection } from "./ApprovalsSection";
import { BulkImporterSection } from "./BulkImporterSection";
import { CardStudioSection } from "./CardStudioSection";
import { DebugSection } from "./DebugSection";
import { EconomyDashboardSection } from "./EconomyDashboardSection";
import { LogsCodesReportsSection } from "./LogsCodesReportsSection";
import { RarityFinishManager } from "./RarityFinishManager";
import { TradeInspectorSection } from "./TradeInspectorSection";
import { UserModerationSection } from "./UserModerationSection";

type AdminSection = "approvals" | "catalog" | "bulk" | "users" | "trades" | "economy" | "logs" | "debug";

export function AdminPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const catalogQuery = useCatalog();
  const [section, setSection] = useState<AdminSection>("bulk");
  const [catalogMode, setCatalogMode] = useState<"studio" | "tiers">("studio");

  if (!catalogQuery.data) return <p className="p-6 text-sm text-slate-400">Loading catalog...</p>;
  const catalog = catalogQuery.data;

  const tabs: Array<{ id: AdminSection; label: string }> = [
    { id: "approvals", label: t("admin.tabApprovals") },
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
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                section === tab.id
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-surface-900 text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {section === "approvals" && <ApprovalsSection />}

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
      {section === "economy" && <EconomyDashboardSection catalog={catalog} />}
      {section === "logs" && <LogsCodesReportsSection />}
      {section === "debug" && <DebugSection profile={profile} />}
    </div>
  );
}