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
    version: "1.1.3",
    date: "2026-11-29",
    title: {
      en: "Account-Linked Sources, Bommel Finish Icon & Helper Tools",
      de: "Account-Quellen, Bommel-Finish-Icon & Helfer-Tools",
    },
    summary: {
      en: "New app & Bommel finish icons, clickable account-linked card sources with Index source search, upgraded Helper & Economy tools, rarity-ordered card ranks, and trade/notification fixes.",
      de: "Neue App- & Bommel-Finish-Icons, klickbare Account-Quellen mit Quellen-Suche im Index, erweiterte Helfer- & Wirtschafts-Tools, nach Seltenheit sortierte Kartenränge sowie Handels- & Benachrichtigungs-Fixes.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Card sources are now tied to player accounts (separating Source and Published by), clickable across Card Details, Index, and Collection to jump straight to that player's profile, and searchable directly in the Index.",
          de: "Kartenquellen sind jetzt mit Spieler-Accounts verknüpft (getrennt in Quelle und Veröffentlicht von), in Kartendetails, Index und Sammlung direkt anklickbar zum Profil und im Index durchsuchbar.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added a custom Bommel icon in the bottom-left corner of Bommel-finish cards and a unified app & taskbar icon.",
          de: "Eigenes Bommel-Icon unten links auf Karten mit Bommel-Finish sowie ein einheitliches App- & Taskleisten-Icon hinzugefügt.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Upgraded Helper & Card Request tools: Economy tab for Helpers, live Total & Online Players counters, 50 rarest unpulled cards, full card stats & duplicate comparison in request review, 7-day declined card previews, 7-day editing of accepted cards, 24h republishing of own declined cards, pending count badge on the Helper tab, and Admin revert for accepted requests.",
          de: "Helfer- & Kartenvorschlag-Tools erweitert: Wirtschafts-Tab für Helfer, Live-Zähler für Gesamt- & Online-Spieler, 50 seltenste ungezogene Karten, vollständige Kartenwerte & Duplikat-Vergleich bei der Prüfung, 7-Tage-Vorschau für abgelehnte Karten, 7-Tage-Bearbeitung angenommener Karten, 24h-Veröffentlichung eigener Ablehnungen, Zähler-Badge am Helfer-Tab und Admin-Rückgängigmachung.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "New cards (via Card Studio, Bulk Importer, or Card Requests) now automatically slot into their rarity's rank block instead of the bottom, plus mass source/publisher assignment in Card Studio.",
          de: "Neue Karten (über Karten-Studio, Massen-Import oder Vorschläge) werden jetzt automatisch in den Rang-Block ihrer Seltenheit einsortiert, plus Massen-Zuweisung von Quelle & Veröffentlicher im Karten-Studio.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed new cards received in trades showing a gray bar instead of green, Helper role badge now displays on the Leaderboard, and clicking a notification now removes it.",
          de: "Neue Karten im Handel zeigen jetzt wieder den grünen Balken statt grau, die Helfer-Rolle wird auf der Rangliste angezeigt und das Anklicken einer Benachrichtigung entfernt sie direkt.",
        },
      },
    ],
  },
  {
    version: "1.1.2",
    date: "2026-11-29",
    title: {
      en: "Card Requests, Card Visuals & Quality-of-Life",
      de: "Kartenvorschläge, Karten-Design & Komfort",
    },
    summary: {
      en: "In-game card requests with a Helper review role, upgraded card visuals, global rarest collected filter in the Index, pull-menu favoriting, and Linux AppImage auth fix.",
      de: "Kartenvorschläge im Spiel mit Helfer-Rolle, verbessertes Karten-Design, globaler „Seltenste gesammelt“-Filter im Index, direktes Favorisieren beim Öffnen und Linux-AppImage-Login-Fix.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "In-game Card Requests: players can now submit card suggestions with live 3D preview, while Admins and Helpers can review, adjust, and publish them with a full acceptance log.",
          de: "Kartenvorschläge im Spiel: Spieler können jetzt eigene Karten mit Live-3D-Vorschau vorschlagen; Admins und Helfer können sie prüfen, anpassen und mit vollständigem Annahme-Log freischalten.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "You can now favorite pulled cards immediately via the star button in the bottom-right corner of the pack opening screen.",
          de: "Gezogene Karten können jetzt direkt über den Stern unten rechts im Pack-Menü favorisiert werden.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added a \"Rarest Collected (Global)\" filter in the Index to view the rarest cards owned across all players.",
          de: "Neuer Filter „Seltenste gesammelt (Global)“ im Index, um die seltensten weltweit gesammelten Karten aller Spieler anzuzeigen.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Upgraded card visuals with thicker colored borders, larger rank numbers & card names, smooth moving Special Edition border lines, and per-card custom colors & effects for Special Edition cards.",
          de: "Karten-Design verbessert: dickere farbige Rahmen, größere Rangnummern & Kartennamen, flüssige bewegte Sonderausgabe-Rahmenlinien sowie individuelle Farben & Effekte für Sonderausgabe-Karten.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed Discord OAuth PKCE login failing on Linux AppImage.",
          de: "Behebt einen Discord-Login-Fehler (PKCE) unter Linux-AppImage.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed profile banner thumbnail wheel-zoom also scrolling the customization menu, and sorted profile wishlist cards from rarest to least rare (left to right).",
          de: "Behebt ein Problem, bei dem das Zoomen des Profil-Banners mit dem Mausrad gleichzeitig das Menü mitscrollte, und sortiert Wunschlisten-Karten im Profil von selten nach häufig (links nach rechts).",
        },
      },
    ],
  },
  {
    version: "1.1.1",
    date: "2026-11-29",
    title: {
      en: "Auto-Updater & Minor Fixes",
      de: "Auto-Updater & kleine Fixes",
    },
    summary: {
      en: "Automatic startup updates with progress bar, plus profile and home page bug fixes.",
      de: "Automatische Updates beim Start mit Fortschrittsbalken sowie Profil- und Startseiten-Bugfixes.",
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
          en: "Fixed profile favorite showcase cards not sorting from rarest to least rare.",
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
