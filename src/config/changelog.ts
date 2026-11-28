import type { AppLanguage } from "@/types/domain";

export type ChangelogTag = "feature" | "improvement" | "fix" | "balance";

export interface LocalizedText {
  en: string;
  de: string;
}

export interface ChangelogChange {
  tag: ChangelogTag;
  text: LocalizedText;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: LocalizedText;
  summary: LocalizedText;
  changes: ChangelogChange[];
}

export function pickLocalizedText(text: LocalizedText, language: AppLanguage): string {
  return language === "de" ? text.de : text.en;
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: "1.0.0",
    date: "2026-11-28",
    title: {
      en: "Official Launch",
      de: "Offizieller Launch",
    },
    summary: {
      en: "Welcome to Bommel Gacha v1.0.0! Collect cards and trade with friends.",
      de: "Willkommen bei Bommel Gacha v1.0.0! Sammle Karten und tausche mit Freunden.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Release of Bommel Gacha v1.0.0 with all core features.",
          de: "Release von Bommel Gacha v1.0.0 mit allen Kernfunktionen.",
        },
      },
    ],
  },
];
