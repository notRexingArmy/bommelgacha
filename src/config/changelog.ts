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
    version: "1.3.0",
    date: "2026-12-07",
    title: {
      en: "Minigame, Secret Reveals, Self-Hosted Migration & Major Polish",
      de: "Minispiel, Secret-Enthüllungen, Neuer Server & Großes Update",
    },
    summary: {
      en: "A huge 1.3 update bringing the Desktop Pack Minigame, case-style pack opening, Secret rarity reveal animations, seasonal card events, a redesigned Bounty Board, major speed upgrades, and our move to a dedicated self-hosted server.",
      de: "Ein großes 1.3-Update mit dem Desktop-Pack-Minispiel, Case-Pack-Öffnung, Secret-Raritäts-Animationen, saisonalen Karten-Events, neuem Kopfgeld-UI, deutlichen Geschwindigkeitsverbesserungen und dem Umzug auf einen eigenen Server.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Added the Desktop Pack Dino Minigame on the Home screen with a resizable play area while playing (desktop-only for now).",
          de: "Desktop-Pack-Dino-Minispiel auf der Startseite hinzugefügt, inklusive vergrößerbarem Spielfeld während des Spielens (vorerst nur Desktop).",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added a case-style spinning reel animation option when opening packs.",
          de: "Option für eine Case-ähnliche Dreh-Animation beim Öffnen von Packs hinzugefügt.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Secret Rarity Reveal Hook: dramatic fake-out frame crack animation and audio sting on first-time Secret pulls, plus a permanent 'First Discovered by' plaque in the Index.",
          de: "Secret-Raritäts-Enthüllung: dramatische Fake-Out-Bruch-Animation mit Soundeffekt beim ersten Secret-Pull sowie einer dauerhaften 'Zuerst entdeckt von'-Plakette im Index.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added support for Seasonal & Limited-Time Card Events with event-exclusive cards pullable during active windows.",
          de: "Unterstützung für saisonale und zeitlich begrenzte Karten-Events hinzugefügt, inklusive Event-exklusiver Karten.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added a new Economy overview page displaying live server-wide market stats.",
          de: "Neue Ökonomie-Übersichtsseite mit Live-Marktdaten für den gesamten Server hinzugefügt.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Reworked the Post Bounty modal into a two-column visual composer for a clearer overview of your cards.",
          de: "Das Kopfgeld-Erstellen-Fenster wurde für eine bessere Kartenübersicht als zweispaltiger visueller Composer überarbeitet.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Rare Pulls feed upgrades: seamless Holo & Bommel flair animations, clickable player names to open profiles, and clickable entries to inspect the pulled card.",
          de: "Verbesserungen im Seltene-Pulls-Feed: nahtlose Holo- & Bommel-Effekte, anklickbare Spielernamen für Profile sowie anklickbare Einträge zum Betrachten der Karte.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Top 3 players now display Gold, Silver, and Bronze rank badges on their profiles, and every pack now features the Bommel Gacha icon at its center.",
          de: "Die Top 3 Spieler erhalten nun Gold-, Silber- und Bronze-Rangboxen im Profil, und jedes Pack trägt jetzt das Bommel-Gacha-Icon in der Mitte.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Migrated to a dedicated self-hosted server with faster startup loading, backend optimizations, and server-side rate limiting (please sign in with Discord once after updating).",
          de: "Umzug auf einen eigenen Server mit schnellerem App-Start, Backend-Optimierungen und serverseitigem Rate-Limiting (bitte nach dem Update einmal neu mit Discord anmelden).",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed partner BommelCoins always displaying as 0 in trades, and fixed mobile trade acceptance occasionally failing silently or clipping modals.",
          de: "Fehler behoben, bei dem BommelCoins des Tauschpartners immer als 0 angezeigt wurden, sowie Fixes für das Annehmen und Darstellen von Tauschen auf dem Handy.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed offered cards sometimes appearing stale or missing on the Bounty Board, and fixed vertical page scrolling getting blocked when hovering over card rows on the Home screen.",
          de: "Fehler mit veralteten oder fehlenden Karten beim Kopfgeld-Erstellen behoben und vertikales Scrollen über Kartenreihen auf der Startseite ermöglicht.",
        },
      },
    ],
  },
  {
    version: "1.2.2",
    date: "2026-12-01",
    title: {
      en: "Performance, Caching & Announcement Fixes",
      de: "Performance-, Caching- & Ankündigungsfixes",
    },
    summary: {
      en: "Major data and loading optimizations across mobile and desktop along with fixes for rare pull feeds and mobile online status.",
      de: "Große Daten- und Ladeoptimierungen auf Handy und Desktop sowie Fixes für den Seltene-Pull-Feed und den mobilen Online-Status.",
    },
    changes: [
      {
        tag: "improvement",
        text: {
          en: "Added a top-bar Quest notification icon whenever you have quest rewards ready to claim.",
          de: "Quest-Symbol in der oberen Leiste hinzugefügt, sobald Quest-Belohnungen abgeholt werden können.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Added persistent mobile image caching for much faster repeat loads and lower data usage.",
          de: "Dauerhaftes Bild-Caching auf dem Handy für deutlich schnelleres Laden und weniger Datenverbrauch hinzugefügt.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Faster tab switching and reduced network loading across Home, Index, and Leaderboard.",
          de: "Schnellerer Tab-Wechsel und weniger Ladevolumen auf Startseite, Index und Rangliste.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Database and Storage optimizations.",
          de: "Datenbank- und Speicher-Optimierungen.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Wishlists exceeding the 10-card limit are now automatically trimmed from the oldest entries.",
          de: "Wunschlisten über dem 10-Karten-Limit entfernen nun automatisch die ältesten Einträge.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Pack regeneration speed events now preserve your remaining timer progress smoothly when ending and clear active event banners promptly for everyone.",
          de: "Pack-Regenerations-Events behalten beim Auslaufen die verbleibende Restzeit bei und beenden Event-Anzeigen pünktlich für alle.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed selected card counts in trades occasionally showing stale extra cards when switching partners.",
          de: "Fehler behoben, bei dem beim Partnerwechsel in Tauschen manchmal falsche veraltete Karten mitgezählt wurden.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed the update banner on mobile overlapping the top bar instead of sitting cleanly above it.",
          de: "Update-Hinweis auf dem Handy überlappt nicht mehr die obere Navigationsleiste.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed 'Rarest Collected (Global)' in the Index to work properly with Holo and Bommel variant filters.",
          de: "'Seltenste Gesammelte (Global)' im Index funktioniert nun auch mit Holo- und Bommel-Variantenfiltern.",
        },
      },
    ],
  },
  {
    version: "1.2.1",
    date: "2026-12-01",
    title: {
      en: "Trading Overhaul, Mobile Push Alerts, Profiles & Bugfixes",
      de: "Handels-Update, Mobile Push-Alerts, Profile & Bugfixes",
    },
    summary: {
      en: "Trade with BommelCoins, colored trade rarity breakdowns, mobile push notifications, image cropping for card requests, reworked Settings & Bug Reports, Wishlist drop boosts, and a big batch of visual, mobile, and stability fixes.",
      de: "Tauschen mit BommelCoins, farbige Seltenheits-Übersicht im Handel, mobile Push-Benachrichtigungen, Bildzuschnitt für Kartenvorschläge, überarbeitete Einstellungen & Bug-Meldungen, Wunschlisten-Boost sowie viele Grafik-, Mobil- und Stabilitätsfixes.",
    },
    changes: [
      {
        tag: "feature",
        text: {
          en: "Color-coded card counts per rarity, Holo/Bommel tier, and BommelCoins available in trade views.",
          de: "Farbige Kartenanzahl pro Seltenheit, Holo-/Bommel-Stufe und BommelCoins verfügbar direkt im Tausch.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Card Request Image Cropper: crop snippets when requesting a card with auto-formatting and one-click revert to the original image.",
          de: "Bildzuschnitt bei Kartenvorschlägen: Schneide Bilder beim Vorschlagen zu (inkl. Auto-Formatierung und Zurücksetzen auf das Original).",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Mobile Push Notifications: alerts for full packs (10/10), live events, and optional rare pulls.",
          de: "Mobile Push-Benachrichtigungen: Hinweise auf dem Handy für volle Packs (10/10), Live Events und optionale seltene Pulls.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Optional taskbar badge showing your available pack count.",
          de: "Optionale Anzeige deiner verfügbaren Packs direkt auf dem Desktop-Taskleisten-Icon.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Scheduled event countdowns, rarity-specific boost events, and live Discord notifications.",
          de: "Geplante Event-Countdowns, Boosts für einzelne Seltenheiten und Discord-Meldungen.",
        },
      },
      {
        tag: "feature",
        text: {
          en: "Added 🏳️‍🌈 as a reaction for Community Rare Pulls.",
          de: "🏳️‍🌈 steht jetzt als Reaktion bei den Community Rare Pulls bereit.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Reworked Settings: organized Settings into category tabs with Banner & Colors integrated into Profile & Appearance.",
          de: "Überarbeitete Einstellungen: Kategorie-Tabs mit integriertem Banner & Farben unter Profil & Aussehen.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Page Width Option: choose between Small, Normal, and Large menu/page width in Settings.",
          de: "Menü- & Seitenbreite: Wähle in den Einstellungen zwischen Schmal, Normal und Breit.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Rarity filter pills in Index and Collection are color-coded with subtle effects and a mysterious ??? slot in Index.",
          de: "Filter in Index und Sammlung sind farbig mit dezenten Effekten sowie einem geheimnisvollen ???-Slot im Index.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Profile online indicators now show Desktop, Mobile, or both.",
          de: "Profil-Status-Icons zeigen an, ob jemand am Desktop, Mobil oder auf beiden aktiv ist.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Profile Favorites Cap: Favorite cards on profiles are capped at 12 and scroll horizontally.",
          de: "Favoriten-Limit im Profil: Profil-Favoriten sind auf 12 Karten begrenzt und nach rechts scrollbar.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Notifications now show the sender's name and open directly into that trade.",
          de: "Benachrichtigungen zeigen nun den Absender an und öffnen beim Klick direkt den jeweiligen Tausch.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Keep Open Trade Window: clicking back to Trading keeps your active trade view open.",
          de: "Offenen Tausch behalten: Beim Zurückwechseln in den Handel bleibt dein aktueller Tausch geöffnet.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Hover-Expand Trade Dock: hovering over selected cards while editing a trade expands the dock (toggleable in Settings).",
          de: "Tausch-Kartenbox per Hover vergrößern: Klappt beim Bearbeiten per Hover auf (in den Einstellungen umschaltbar).",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Trade Accept Confirmation: added a confirmation prompt before accepting a trade (toggleable in Settings).",
          de: "Tausch-Bestätigung: Sicherheitsabfrage vor dem Annehmen eines Tauschs (in den Einstellungen umschaltbar).",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Trade point differences are rounded to whole numbers.",
          de: "Punkt-Differenzen im Handel werden auf ganze Zahlen gerundet.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Reworked Bug Report Menu: cleaner tabbed bug submission with categories and report status tracking.",
          de: "Überarbeitetes Bug-Menü: Übersichtliche Tabs mit Kategorien und Status-Verlauf deiner Meldungen.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Fast Mobile Card Loading: card images now load noticeably faster and more reliably on mobile.",
          de: "Schnelleres Laden auf Mobilgeräten: Kartenbilder laden auf dem Handy deutlich schneller und zuverlässiger.",
        },
      },
      {
        tag: "improvement",
        text: {
          en: "Database Optimizations: optimized history & storage limits across profiles, trades, and community feeds.",
          de: "Datenbank-Optimierungen: Verlaufsdaten und Speicherlimits für Handel, Profile und Feeds optimiert.",
        },
      },
      {
        tag: "balance",
        text: {
          en: "Wishlist capped at 10 cards with a subtle luck boost toward wishlisted cards of the pulled rarity.",
          de: "Wunschliste auf 10 Karten begrenzt mit leichtem Glücksboost innerhalb der gezogenen Seltenheit bei Wunschkarten.",
        },
      },
      {
        tag: "balance",
        text: {
          en: "Reduced repeat drops of the exact same card across your next 3 packs.",
          de: "Weniger direkte Wiederholungen derselben Karte in den nächsten 3 Packs.",
        },
      },
      {
        tag: "balance",
        text: {
          en: "Raised the maximum cards per trade from 20 to 25.",
          de: "Kartenlimit pro Tausch von 20 auf 25 erhöht.",
        },
      },
      {
        tag: "balance",
        text: {
          en: "Rare pulls from opened packs now announce to Community Rare Pulls once you close the pack.",
          de: "Seltene Pack-Pulls werden erst nach dem Schließen des Packs in den Community Rare Pulls angekündigt.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed scrolling inside menus and modals on Linux desktop (.AppImage).",
          de: "Scrolling in Menüs und Fenstern unter Linux-Desktop (.AppImage) behoben.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed Bommel and Holo card border jitter, black corner artifacts, and diagonal line reflections.",
          de: "Flimmern, schwarze Ecken und schräge Reflexionslinien bei Bommel- und Holo-Karten behoben.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed the TopNav pack counter and Pack Speed timer bar not updating immediately on pack regen or Live Event changes.",
          de: "Pack-Zähler oben rechts sowie Pack-Speed-Leiste aktualisieren sich jetzt sofort bei neuen Packs oder Events.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed Community Rare Pulls feed height on the Home page to fill the full panel.",
          de: "Höhe des Community Rare Pulls-Felds auf der Startseite füllt nun das ganze Panel.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed missing cards in Fusion for large collections.",
          de: "Fehlende Karten in der Fusion bei großen Sammlungen behoben.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed image upload permission error when submitting a Card Request.",
          de: "Upload-Berechtigungsfehler beim Vorschlagen einer Karte behoben.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed a crash when switching between player profiles and tabs.",
          de: "Absturz beim Wechseln zwischen Spielerprofilen und Tabs behoben.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed blocked player profile view so blocked users can still view the profile with a clear block banner.",
          de: "Blockierte Spieler können Profile nun weiterhin mit einem klaren Block-Hinweis öffnen.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed truncated button text in the player dropdown menu.",
          de: "Abgeschnittenen Text im Spieler-Dropdown-Menü behoben.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed Daily Streak modal height and scrolling on mobile.",
          de: "Tägliche-Serie-Menü auf dem Handy scrollbar und passend skaliert gemacht.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Fixed mobile Index layout so rarity, owned counts, and owners fit cleanly without horizontal scrolling.",
          de: "Index-Ansicht auf dem Handy korrigiert, damit Seltenheit, Besitz und Besitzer ohne Seitwärts-Scrollen sichtbar sind.",
        },
      },
      {
        tag: "fix",
        text: {
          en: "Updated the Android mobile app icon.",
          de: "Android App-Icon aktualisiert.",
        },
      },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-11-30",
    title: {
      en: "Android Support, Card Fusion, Quests, Bounties and more",
      de: "Android-App, Karten-Fusion, Quests, Kopfgeld und mehr",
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
          en: "Mint # badges are now visible across your collection and trades.",
          de: "Mint-#-Abzeichen werden jetzt in Sammlung und Handel angezeigt.",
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
          en: "Equipable badges next to usernames, customizable profile section order and Homepage section toggles.",
          de: "Ausrüstbare Abzeichen neben Spielernamen, anpassbare Profil-Reihenfolge und Startseiten-Einstellungen.",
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
      en: "Account-Linked Sources, Bommel Finish Icon",
      de: "Account-Quellen, Bommel-Finish-Icon",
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
