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
    version: "1.1.1",
    date: "2026-11-29",
    title: {
      en: "Minor Update",
      de: "Kleines Update",
    },
    summary: {
      en: "Minor update with bug fixes and automatic startup updates.",
      de: "Kleines Update mit Bugfixes und automatischen Updates beim Start.",
    },
    changes: [
      {
        tag: "improvement",
        text: {
          en: "Added automatic startup updating with a live progress bar so the app stays up to date automatically on launch.",
          de: "Automatisches Update beim Start mit Fortschrittsbalken hinzugefügt, damit die App immer automatisch aktuell bleibt.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed the Recent Trades section on the home page not displaying your completed trades.",
          de: "Behebt ein Problem, bei dem die letzten Trades auf der Startseite nicht angezeigt wurden.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed profile favorite / showcase cards not sorting from rarest to least rare.",
          de: "Behebt ein Problem, bei dem Favoriten-Karten im Profil nicht von selten nach häufig sortiert wurden.",
        },
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-29",
    title: {
      en: "Badges, Streaks, Wishlist & Performance",
      de: "Abzeichen, Login-Serien, Wunschliste & Performance",
    },
    summary: {
      en: "Major content, quality-of-life, balance and achievements, daily login streaks, card wishlists and pull reactions.",
      de: "Großes Inhalts-, Komfort- und Balance-Update mit Abzeichen, täglichen Login-Serien, Karten-Wunschlisten und Pull-Reaktionen.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Achievement Badges across 11 categories (Collection, Top Rank, Holo, Bommel, Packs, Trades, Login Streak, Bad Luck, Scrapper) with pinning and player rarity percentages.",
          de: "Abzeichen in 11 Kategorien (Sammlung, Top-Rang, Holo, Bommel, Packs, Handel, Login-Serie, Pech, Verwerter) mit Anpinn-Funktion und Spieler-Statistiken.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Daily Login Streak system (CET) with 7-day escalating BommelCoin & bonus pack rewards and a toggleable daily reward popup.",
          de: "Tägliche Login-Serie (MEZ) mit steigenden 7-Tage-Belohnungen (BommelCoins & Bonus-Packs) und abschaltbarem Belohnungs-Popup.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Card Wishlist for specific Normal, Holo, and Bommel finishes, showcased on profiles and highlighted during trades.",
          de: "Karten-Wunschliste für gezielte Normal-, Holo- und Bommel-Finishes, sichtbar im Profil und hervorgehoben im Handel.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Emoji reactions on Community Rare Pulls with hover reactor previews and a full reaction history modal.",
          de: "Emoji-Reaktionen auf seltene Community-Züge mit Hover-Vorschau und vollständigem Reaktions-Verlauf.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Notification category filters (All, Trades, Friends, Badges, Other), friend request popups and lower memory usage.",
          de: "Benachrichtigungs-Filter (Alle, Handel, Freunde, Abzeichen, Sonstiges), Freundschaftsanfrage-Popups und geringerer RAM-Verbrauch.",
        },
      },
    ],
  },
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
