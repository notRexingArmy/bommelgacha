import type { AppLanguage, FinishVariantRecord, UserCardRecord } from "@/types/domain";

export function formatFinishDisplayName(finish: FinishVariantRecord, language: AppLanguage): string {
  const raw = language === "de" ? finish.name_de : finish.name_en;
  return finish.tier_order >= 1 ? raw.toUpperCase() : raw;
}

export function formatCopyBadge(
  copies: Pick<UserCardRecord, "finish_id">[],
  finishes: FinishVariantRecord[],
  language: AppLanguage,
): string | undefined {
  if (copies.length <= 1) return undefined;
  const specialFinishes = [...finishes]
    .filter((f) => f.tier_order >= 1)
    .sort((a, b) => a.tier_order - b.tier_order);

  const parts: string[] = [`×${copies.length}`];
  for (const finish of specialFinishes) {
    const count = copies.filter((c) => c.finish_id === finish.id).length;
    if (count > 0) {
      parts.push(`${count} ${formatFinishDisplayName(finish, language)}`);
    }
  }
  return parts.join(" · ");
}
