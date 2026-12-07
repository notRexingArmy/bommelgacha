# Bommel Gacha — TODO

## FIXED STUFF / CHANGED STUFF (FOR CHANGELOG)

- add an icon at the top for quests that you can accept
- auto force away the wishlists if someone has more than the cap (remove earliest ones)
- when pack regen event ends, the pack time that is left (so 2 minutes left when event ends leaves that time at 2 minutes (changes visual aspect of the progress bar, also need to enforce the event and its visuals ending definitely for everyone))
- when trading, even if you give like 1 common and 2 uncommon, sometimes it shows more, like 4 (i think depending on when you clicked it and such)
- update button at the top on mobile is infront of the top window, a bit lower
- when filtering in index for variants like holo only or bommel only, the rarest collected (Global) doesnt work, only shows your own cards
- when using a larger menu width, the profile background is not accounted for properly and looks different to other widths
- add an admin panel option to change a quest specific reward or add new quests/delete quests
- add an automatic badge creator in adminpanel (that should also autoupdate badges even if the version wasnt updated!)
- add a proper loading screen for pages when they are loading (and if they timeout due to database problems, and maybe some error messages as well, like error codes rather)
- make it possible to when choosing a thumbnail for your profile that you can zoom out a bit as well
- add a feature recommendation feature for users under profile dropdown menu
- can see the secret rarity in trades filters, fix that
- instead of pushing a notification on desktop (per adminpanel) that a new update is out, should be the top yellow bar with new update and install button immediately
- sometimes gives false push notifs even though packs are not full
  - add push notifs for getting a trade request, off by default, can be enabled
- change the top quest icon so its like the trade info icon a yellow icon with a number beside community and quests at the top tab
- quest icon works, but quest only update once you look in the quest tab (finishes once you look in there!)
- event log should only keep the last 48 hours (like what events were there in adminpanel!)
- make it so i can access inventories of players and give/remove cards (add that to the user and moderation adminpanel tab)
- instead of loading every card immedaitely in card studio and tiers for adminpanel, maybe make it in pages of 50
- for custom badge creation, i should be able to view current badges and add a new tier anywhere in the row of it
  - also make the badge creator a bit more clear as in the text of like Pill (z.B.: ...)
  - also that when i select say the packs opened requirement, that the text represents that
  - also a preview of how it would look in a profile tab for users
- add the economy tab as public, rework a bit tho
  - the most traded cards section should only have the top 10, same for rarest unpulled cards in there,
  - add it in the profile dropdown menu, where the feature button is, and make the feature addition button with the bug report one, so it says to Submit Bug/Feature and you can select (is bug menu by default)
- when viewing owners of a card, should show if someone has the mint 1, 2 or 3
- make the the height of the bottom and top bar of mobile a bit adjustable in settings (as in can make it higher or lower or reset to standard)
- when viewing collection in mobile, should show 3 cards in a row instead of only 1
- the list view in collcetion has problems:
  - the mint and total number of cards is basically inside of each other
  - rarity name doesnt show
  - when you have a holo card, the points and favourite button get pushed to the right and are out of screen (even worse if you have bommel and holo)
- event started popup at the bottom is half inside the bottomnav of the phone itself! (might be an all popup thing down there!)
- bommel animation kind of stops as in the colors, like it just shows a black bar going through the card and then teleports to the beginning of the animation
- you can still scroll in the background when a menu is open

- both mobile and desktop, when viewing a card and filtering for its other variant, say when you have a holo and normal card, and you have the holo design by default, when clicking on the variant of normal in copies or mint versions, the card still looks holo, it should be the one selected
- add a debug option to have everything unlocked from the shop
- only show mobile bar height settings on mobile
- paginate fusion eligible cards in pages of 50
- remove shop titles, upgrade name styles to exclusive animated effects (RGB glitch, inferno fire, holo prism, prismatic flow, molten gold, cyber pulse), add category labels and clickable loadout slot filters in wardrobe
- display equipped card backs when viewing cards in own and other players' collections
- display equipped profile frames and animated name styles in friends & leaderboard tabs
- Linux AppImage auto-rename to `Bommel Gacha.AppImage` and PipeWire / GStreamer audio support
- for the standard skin of a pack, the top is not the same tone as the rest of the pack when opening (overall for every skin the top is not completely correct, its a bit tone shifted)
- can remove the glow option on a player profile (and remove it from players that are already using it!)
- holo in trade menu has the black bar like not clean flow animation wise, it becomes a black bar for a bit and resets for the animation
- reworked Glitch profile frame animation & colors and added 23 new shop cosmetics (6 pack skins, 6 card backs, 6 animated profile frames, 5 synthesized sound packs)
- if a mint 1 for example gets destroyed somehow, be it fusion or dismantling, the count shuffles and the former mint 2 is now 1, former 3 is 2 etc. (should have a check for all in adminpanel to check)
- counter offers should keep your cards as well in the trade (not just the other sides cards)
- add a collect all button for quests
- open next pack option when having opened a single one and another one is possible to open (or an open all button as well)
- discord webhook for rare pulls fixed & dedicated Rare Pull / Event webhook test buttons added
- fixed sticky top navbar disappearing and profile/notifications dropdown positioning when scrolled
- Legendary+ Pick-1-of-2 Choice mechanic (default 33% Legendary, 20% Mythical, 10% Special Edition, configurable per rarity in Admin Panel, plus Debug Mode local choice animation tester)
- fixed pack cooldown ring arc syncing immediately with the front indicator dot on tab/app resume
- rank 69 special animated shimmer color effect on `#69` rank numbers
- added player interface settings to toggle top-bar/navigation items on or off safely without breaking the navbar layout
- hid `0` badges on Market and Community navigation tabs when there are no pending trades/claimable quests
- overflow/extra packs above 10/10 now display `+X` beside 10/10 (capped at configurable max extra packs in Admin Panel, default 20)
- removed duplicate navigation visibility box in Settings
- added Admin Panel controls to configure or disable the trading fair-value ratio
- hid Secret rarity and Secret cards from Helpers across Helper Catalog Browser, Card Requests stats, and Live Metrics
- Pick-1-of-2 Choice now displays the 3rd mystery slot, plays a charge + explosion animation before revealing the 2-card choice, and scales cleanly on mobile
- fixed Pick-1-of-2 3rd card revealing rarity/choice spoilers prematurely and exploding too fast (now stays disguised as a normal card back until card 2 settles, builds suspense, charges slowly, and explodes into the choice)
- expanded badge colors (7 -> 27 metals/colors) and badge icons (15 -> 40 icons) with All / Unused / Used filters and hover tooltips showing where each icon or color is already used
- temporarily disabled the duplicate image detector across card studio, bulk importer, and card requests
- fixed Economy tab React Hooks order crash (`Rendered more hooks than during the previous render.`)
- reworked Luckiest & Unluckiest Players to use transparent, dismantle-proof Luck Points per pack (self-pulled only, `100%` = server average) with a formula breakdown and public Economy tab visibility
- fixed Holo/Bommel event probability scaling so high Bommel event multipliers aren't bottlenecked by Holo's base 10% roll, and added a Local Debug Event host in Debug Mode (private to your session with high multiplier presets & live effective odds preview)
- released the Shop publicly (`FEATURE_FLAGS.SHOP_PUBLIC_ENABLED = true` and `system_config.shop_enabled = true`)
- added PC-only CS:GO case-opening single-pack animation setting (disabled by default, hidden & disabled on mobile, 3 top-to-bottom horizontal reels with rare near-misses next to Legendary/Mythical cards)
- fixed dotted `0` on the home pack counter by switching the `0 / 10` counter from monospace to clean `tabular-nums`
- added a subtle `PLAY` mini-game trigger in the bottom-left of the home pack box that expands into a Pack Runner mini-game using your equipped pack skin (mouse/tap or spacebar, PC-only, stretchable height, variable jump height, 1,000+ puddle hard mode, and Debug invincibility toggle)
- finished Secret Rarity Reveal Hook (`First Discovered by [Player]` clickable plaque directly inside Index rows + fake-out crack & audio sting)
- styled `#1`, `#2`, `#3` Rank boxes on player profiles in glowing Gold, Silver, and Bronze
- fixed vertical page wheel scrolling when hovering over horizontal card carousels on Home and Profile
- added card-style animated Holo & Bommel sheen overlays and badges to the Rare Pulls feed
- made Rare Pulls Holo/Bommel sweep animation truly seamless, made player names open their profile, and made clicking any Rare Pull box open the pulled player's card
- added the Admin Panel "Card Events" tab under Card Studio & Tiers for seasonal/limited-time cards & event packs (hidden from public until activated in their window)
- added a Debug-only "Sets" tab under Cards in the navbar styled after tiered pack lists (tier groups matching rarities, search + sort/progress filter, right-side card banner list sorted Rank #1 -> lowest with rarity-colored ranks, rarity badges, and 15-per-page pagination + achievers list), automatic set completion/loss synced with ownership (`SUM(card points) / 4`), Set-loss warnings before dismantling/trading/fusing, clickable `Total Points (with Sets)` / `+X Points from Sets` toggle on Profile, and a Profile Card Sets button/modal
- optimized app boot & backend startup queries (`0ms` cached catalog hydration + parallel catalog prefetch, eliminated duplicate `INITIAL_SESSION` profile fetch, single-roundtrip `get_catalog_bundle` / `get_rare_pulls_feed` / `get_my_recent_trades` RPCs, lock-free daily streak check when already claimed, fast-path `flush_pack_announcements`, single-CTE `get_my_quests` pack scan, and hot-path composite indexes)
- replaced the center sparkles icon on every pack wrapper visual (Home PackHero, PackOpenerModal, PackDinoGame, Shop previews, Try-On modal) with the game icon (`/app-icon.png`)
- added server-side RPC rate limiting (`enforce_rpc_rate_limit` + `rpc_rate_limits`) on `redeem_promo_code`, `create_trade`, `create_bounty`, `bug_reports`, and `feature_requests`
- fixed partner BommelCoins always showing as `0` in trade composer by fetching `bommel_coins` in `tradeService.listApprovedPlayers`
- fixed mobile trade accept sometimes appearing unresponsive (explicit accept error/abort toast + bottom banner above action buttons, mobile-scrollable `confirmAcceptOpen` dialog with backdrop pointer guard, safe UUID fallback, and non-blocking `prune_old_trades` in SQL)
- fixed Bounty Board offered card staleness and reworked the Post Bounty composer into a two-column visual UI (auto-refresh on open, pagination instead of 40/60 slices, rarity/finish/dupe/unowned filters, newest-first sort, unavailable-copy explanation badges, and Card Set loss warnings)

## KNOWN BUGS / CHANGES NEEDED


- move the storage for card images to cloudflare r2

  - create a github action cron worklow so it does a single GET request to the Supabase REST API so it counts as activity to prevent the 7-day inactivity from supabase

- rework the dupe image detector completely, flags so many false cards and even the actual dupes he doesnt find (currently disabled until reworked)

- [ ] More Mobile Support (iOS?)


## Roadmap


### SHOP RELATED

- [x] Flip `FEATURE_FLAGS.SHOP_PUBLIC_ENABLED` and `system_config.shop_enabled = true` to publish the Shop publicly.
- [ ] Add automated shop rotation schedule / admin rotation editor for `shop_items`.


### v1.3 — Minigames & Community Submissions

Audio & Polish

  [ ] Replace synthesized Web Audio placeholder tones in src/services/soundService.ts with custom .ogg/.wav sound effects (pack tear, card flip, rare pull, Mythical+ spotlight fanfare, UI click, trade accepted).
  [ ] Add optional per-card audio clips (cards.audio_path) playback in CardDetailModal.
  [x] Secret Rarity Reveal Hook: Fake-out lower-tier frame crack animation + audio sting when a Secret card is pulled for the first time, plus a permanent "First Discovered by [Player]" plaque in the index.

  [ ] Pity System integrated with Shop, can buy Packs that give guaranteed Rare+ Card

### v1.4 — Security, Infrastructure & Admin Analytics

[ ] Short-lived Signed URLs + Storage Toggle: Support private bucket signed URLs, Cloudflare R2, or local self-hosted storage (M75q Gen 2 migration toggle).
[ ] Anti-Bot & Anti-Macro Detection: Request timing validation and anomaly flags on rapid pack opens / trade spam.
[x] Server-Side RPC Rate Limiting: Per-user cooldowns on redeem_code, trade creation, bug reports, feature requests, and bounties (and reusable helper for Wonder Picks).
[ ] Real-Time Ban Enforcement: Instant session termination via Supabase Realtime when an admin flags a user, plus an admin audit/analytics dashboard (daily pulls, economy inflation, active users).
[ ] Automated DB Pruning & Backup Cron: Periodic cleanup of old notifications/logs and automated pg_dump snapshots.

### v1.5 - Collection Depth, Sets & Stats

[x] Card Sets / Themes & Set Completion Rewards (Debug Preview): Tiered Card Sets under Cards -> Sets with automatic ownership completion (`SUM(card points) / 4`), live Achievers list, Set-loss warnings on Dismantle/Trade/Fusion, clickable Total Points toggle on Profile, and Profile Card Sets viewer.
[ ] Pack Pools & Pack Completion: Dedicated pack tabs showing which cards belong to a pack; owning every card in a pack marks it completed and awards bonus points/coins.
[ ] Collection Milestones / Pass: Automatic reward track for hitting unique card milestones (25, 50, 100, 250, 500 unique cards, or X Holo/Bommel cards) with cosmetics.
[ ] Card Tags & Lore: Filterable tags on cards (e.g. Gaming, IRL, Classic, Cursed) plus optional fun flavor text/origin stories.
[ ] Personal Pull Stats & Luck History: A stats tab showing pull breakdown by rarity/finish, best pull ever, longest dry streak, and pack history graph.

### v1.6 - Social, Events & Flex Systems

[ ] Wonder Pick: Spend BommelCoins or a daily token to pick 1 random face-down card from a recent pack another player just opened (powered by Supabase Realtime).
[ ] Global Community Goals & "Server Fever": Server-wide weekly milestones (e.g. "Open 5,000 packs together" or "Complete 200 trades") plus a shared bad-luck bar that triggers a 15-minute server-wide Holo/Bommel rate boost.
[x] Limited-Time / Seasonal Cards & Event Packs (Admin Infra Ready): Created `card_events` table, seasonal card window enforcement in `open_packs`, and Admin Panel "Card Events" editor under Card Studio & Tiers (events & hidden seasonal cards stay invisible publicly until enabled).
[ ] Gifting: Send a free pack or duplicate card directly to a friend (pairs well with Birthday rewards).

Profile Flex & Reactions:

  [ ] Showcase Pedestal / Flex Slot: Dedicated spotlight slot on profiles for a player's single rarest pull with its #Mint badge.
  [ ] Profile Titles: Equipable text titles under usernames on the Leaderboard & Profile (e.g. "Bommel Hunter", "Master Trader", "Unluckiest Alive").
  [ ] Profile Guestbook / Reactions: Let friends leave preset stickers or short reactions on profiles and showcase cards.
  [ ] Custom Pull-Announcement Themes: Special chat/feed styling when a player pulls a Mythical+, Secret, or Bommel-finish card.

### v2.0.0 Gameplay, Economy & 3D Overhaul

Packs & Card Progression

[ ] Pack Storefront & Event Packs: Standard, Finish-Boosted, Theme, and Limited Event packs with distinct drop tables.
[ ] Card Ascension (★1–★5): Fuse duplicate cards to star up borders, boost combat stats, and earn prestige badges.
[ ] Finish Transfer ("Foil Essence"): Dismantle Holo/Bommel dupes into essence to upgrade Standard cards (tagged "Crafted").
[ ] Card Battle History: Track per-instance stats (Wins, Raids, Roulettes Survived) that persist across trades and auctions.
[ ] Combat Soundboards: Trigger cards.audio_path voice lines during Duel clashes and Roulette knockouts.

PvP & Party Minigames

[ ] Card Duels (1v1): Turn-based/stat-clash battles using unlocked decks (Rarity + Finish + Tag synergies) for coins, titles, or ranked ELO.
[ ] Card Roulette: Bet 1–5 cards (10% value quota tolerance) into a shared pot and play Russian Roulette; winner takes all.
[ ] Sealed Draft Arena: 2–4 friends draft from 5 temporary packs simultaneously and battle for a coin pot or drafted card.
[ ] Blind Trade Roulette: Players throw 1 card of a minimum rarity into a shuffled pool and receive 1 random card back (never their own).

PvE Endgame

[ ] Dungeons & Raids: Solo or co-op squad boss fights for BommelCoins, upgrade materials, and Raid-exclusive cards.
  - Raids should continue even if all except one person leaves
  - Players can reconnect for a minute if they get kicked or game crashes, if that doesnt happen, they are not allowed to go back in
[ ] Tower of Bommel (Weekly Roguelike): 10-floor procedural climb with run modifiers and push-your-luck boss rewards.
[ ] Async World Boss: Weekend server-wide boss that friends chip down asynchronously for tiered community chests.
[ ] Idle Expeditions: Dispatch 3 unused cards on 4h/12h tag-matched runs for passive coins, dust, and pack fragments.

Economy & Market

[ ] Live Auction House: Timed bidding for low #Mint serials, Secret cards, and Bommel finishes with real-time outbid alerts.
[ ] Bounty Board: Post public coin/card contracts for specific cards or #1–#10 serials that auto-fulfill on match.
[ ] Live Market Price Ticker: Track recent completed trades/auctions per card to show real player-driven market value.
[ ] Card Grading (PSA-Style Slabs): Pay coins to grade cards (8.0–10.0 Pristine), encasing them in acrylic slabs for display/sale.

3D Showcase & Workshop

[ ] Interactive 3D Display Binder: Flip-book binder with custom pages, live tilt-reactive Holo/Bommel shaders, and shareable links.
[ ] 3D Trophy Shelf: Customizable room displaying 3–5 slabbed cards, Raid trophies, and custom lighting.
[ ] Community Card Workshop: In-app custom card submission queue; approved creators get the #1 Mint copy and a creator title.