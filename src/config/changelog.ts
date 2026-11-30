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
    version: "1.2.0",
    date: "2026-11-30",
    title: {
      en: "Android Support, Card Fusion, Quests, Bounties & Live Events",
      de: "Android-App, Karten-Fusion, Quests, Kopfgeld & Live Events",
    },
    summary: {
      en: "Android mobile support, Card Fusion, rotating Daily & Weekly Quests, Bounty Board, Live Events, Wishlist Auto-Match, Card Locking, Auto-Dismantle, and a big wave of quality-of-life & performance upgrades.",
      de: "Android-Unterstützung, Karten-Fusion, rotierende Tägliche & Wöchentliche Quests, Kopfgeld-Tafel, Live Events, Wunschlisten Auto-Match, Karten-Sperre, Auto-Zerlegen sowie viele Komfort- & Performance-Verbesserungen.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Android Mobile Support: play Bommel Gacha on Android.",
          de: "Android-Unterstützung: Spiele Bommel Gacha jetzt auch auf Android.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Card Fusion: combine duplicate cards of the same rarity for a chance to upgrade to a higher rarity up to Legendary.",
          de: "Karten-Fusion: Kombiniere doppelte Karten derselben Seltenheit für die Chance auf eine höhere Seltenheit bis Legendär.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Rotating Daily & Weekly Quests: fresh daily and weekly goals to claim bonus BommelCoins and free packs.",
          de: "Rotierende Tägliche & Wöchentliche Quests: Immer neue tägliche und wöchentliche Aufgaben für Bonus-Coins und Gratis-Packs.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Bounty Board: post bounties offering BommelCoins and/or cards for a specific card so other players can fulfill the trade directly.",
          de: "Kopfgeld-Tafel: Schreibe Kopfgelder mit BommelCoins und/oder Karten für eine gesuchte Karte aus, die andere Spieler direkt erfüllen können.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Discord Rare Pulls: Automatic Discord announcements for rare pulls.",
          de: "Discord-Meldungen: Automatische Discord-Meldungen für seltene Pulls.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Wishlist Auto-Match: Trading and Friends now highlight players who own cards from your wishlist and are looking for your duplicates.",
          de: "Wunschlisten Auto-Match: Im Handel und bei Freunden werden jetzt automatisch Spieler hervorgehoben, die deine Wunsch-Karten besitzen und deine Duplikate suchen.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Live Events: Timed special events that can temporarily increase chances of Holo- or Bommel-cards or make card regeneration faster.",
          de: "Live Events: Zeitlich begrenzte Spezialereignisse, die die Chancen auf Holo- oder Bommel-Karten temporär erhöhen oder die Kartenregeneration beschleunigen.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Auto-Dismantle: Auto-dismantle extra Normal duplicates in Settings.",
          de: "Auto-Zerlegen: Zerlege überschüssige normale Duplikate auf Wunsch automatisch in den Einstellungen.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Card Locking: Lock important cards to protect them from dismantling, fusing, or trading.",
          de: "Karten-Sperre: Sperre wichtige Karten als Schutz vor Zerlegen, Fusionieren oder Tauschen.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Mint numbers & trade history: Mint # badges are now visible across your collection and trades.",
          de: "Mint-Nummern & Tausch-Verlauf: Mint-#-Abzeichen werden jetzt in Sammlung und Handel angezeigt.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Card Details now show full ownership, trade history and the original minter of the card.",
          de: "Kartendetails siehst du den vollständigen Besitzer- und Tausch-Verlauf sowie den ursprünglichen Minter der Karte.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Profiles & customization: equipable badges next to usernames, Rarest Cards and Recently Pulled sections, customizable profile section order, and Homepage section toggles.",
          de: "Profile & Anpassung: Ausrüstbare Abzeichen neben Spielernamen, neue Bereiche für Seltenste & Zuletzt gezogene Karten, anpassbare Profil-Reihenfolge und Startseiten-Einstellungen.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Upgraded Mythical & Divine card visuals.",
          de: "Überarbeitete Optik für Mythisch & Göttliche Karten.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Cleaner grouped navigation, improved 3D card zoom and reworked Daily Login Streak menu.",
          de: "Übersichtlichere Navigation, Zoom in der 3D-Kartenansicht und neues Daily-Login-Menü.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Smoother server performance.",
          de: "Flüssigere Server-Performance.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed Daily Login Streak not updating at the correct time due to timezone issues.",
          de: "Behobener Fehler, bei dem die Login-Serie nicht zur richtigen Zeit aktualisiert wurde, verursacht durch Zeitzone.",
        },
      },
    ],
  },
  {
    version: "1.1.3",
    date: "2026-11-29",
    title: {
      en: "Account-Linked Sources, Bommel Finish Icon & Helper Tools",
      de: "Account-Quellen, Bommel-Finish-Icon & Helfer-Tools",
    },
    summary: {
      en: "New app & Bommel finish icons.",
      de: "Neue App- & Bommel-Finish-Icons.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Card sources are now tied to player accounts.",
          de: "Kartenquellen sind jetzt mit Spieler-Accounts verknüpft.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added a custom Bommel icon in the bottom-left corner of Bommel-finish cards and a unified app & taskbar icon.",
          de: "Eigenes Bommel-Icon unten links auf Karten mit Bommel-Finish sowie ein einheitliches App- & Taskleisten-Icon hinzugefügt.",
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
