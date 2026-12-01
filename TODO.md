# Bommel Gacha — TODO

## FIXED STUFF / CHANGED STUFF (FOR CHANGELOG)

- add an icon at the top for quests that you can accept
- auto force away the wishlists if someone has more than the cap (remove earliest ones)
- when pack regen event ends, the pack time that is left (so 2 minutes left when event ends leaves that time at 2 minutes (changes visual aspect of the progress bar, also need to enforce the event and its visuals ending definitely for everyone))
- when trading, even if you give like 1 common and 2 uncommon, sometimes it shows more, like 4 (i think depending on when you clicked it and such)
- update button at the top on mobile is infront of the top window, a bit lower
- when filtering in index for variants like holo only or bommel only, the rarest collected (Global) doesnt work, only shows your own cards

## KNOWN BUGS / CHANGES NEEDED


- move the storage for card images to cloudflare r2

  - create a github action cron worklow so it does a single GET request to the Supabase REST API so it counts as activity to prevent the 7-day inactivity from supabase



- nerf the daily quest rewards
- rework the dupe image detector completely, flags so many false cards and even the actual dupes he doesnt find

- [ ] More Mobile Support (iOS?)

- when using a larger menu width, the profile background is not accounted for properly and looks different to other widths

- add an admin panel option to change a quest specific reward or add new quests/delete quests


- show when filtering for owners on a card the first 3 mint owners of it

## Roadmap


### SHOP RELATED

- [ ] Flip `FEATURE_FLAGS.SHOP_PUBLIC_ENABLED` (`VITE_ENABLE_SHOP=true`) and `system_config.shop_enabled = true` when ready to publish the Shop (implemented & testable in Admin Debug Mode, gated off for v1.1).
- [ ] Add automated shop rotation schedule / admin rotation editor for `shop_items`.


### v1.3 — Minigames & Community Submissions

Audio & Polish

  [ ] Replace synthesized Web Audio placeholder tones in src/services/soundService.ts with custom .ogg/.wav sound effects (pack tear, card flip, rare pull, Mythical+ spotlight fanfare, UI click, trade accepted).
  [ ] Add optional per-card audio clips (cards.audio_path) playback in CardDetailModal.
  [ ] Secret Rarity Reveal Hook: Fake-out lower-tier frame crack animation + audio sting when a Secret card is pulled for the first time, plus a permanent "First Discovered by [Player]" plaque in the index.

Shop & Economy

  [ ] BommelCoin Shop: Spend coins on extra packs, Mystery Tickets, and unlockable cosmetics.
  [ ] Custom Pack Skins: Unlockable pack wrappers (Gold, Glitch, Neon, Retro) shown during the pack-opening animation.
  [ ] Custom Card Frames / Sleeves: Cosmetic borders players can equip onto their favorite showcase cards.

Daily & Weekly Retention
  [ ] Daily Spin Wheel: Free daily spin for small bonuses (extra pack, coins, temporary luck boost, or mystery ticket).
  [ ] Weekly Spotlight / Featured Card: One rotating card per week with slightly boosted odds and a Home banner preview.
  [ ] Pity System integrated with Shop, can buy Packs that give guaranteed Rare+ Card

### v1.4 — Security, Infrastructure & Admin Analytics

[ ] Short-lived Signed URLs + Storage Toggle: Support private bucket signed URLs, Cloudflare R2, or local self-hosted storage (M75q Gen 2 migration toggle).
[ ] Anti-Bot & Anti-Macro Detection: Request timing validation and anomaly flags on rapid pack opens / trade spam.
[ ] Server-Side RPC Rate Limiting: Per-user cooldowns on redeem_code, trade creation, bug reports, and Wonder Picks.
[ ] Real-Time Ban Enforcement: Instant session termination via Supabase Realtime when an admin flags a user, plus an admin audit/analytics dashboard (daily pulls, economy inflation, active users).
[ ] Automated DB Pruning & Backup Cron: Periodic cleanup of old notifications/logs and automated pg_dump snapshots.

### v1.5 - Collection Depth, Sets & Stats

[ ] Card Sets / Themes & Set Completion Rewards: Group cards into sets (e.g. Season 1, Memes, Inside Jokes, Holiday) using cards.set_id; completing a set grants BommelCoins, a badge, or an exclusive banner/title.
[ ] Pack Pools & Pack Completion: Dedicated pack tabs showing which cards belong to a pack; owning every card in a pack marks it completed and awards bonus points/coins.
[ ] Collection Milestones / Pass: Automatic reward track for hitting unique card milestones (25, 50, 100, 250, 500 unique cards, or X Holo/Bommel cards) with cosmetics.
[ ] Card Tags & Lore: Filterable tags on cards (e.g. Gaming, IRL, Classic, Cursed) plus optional fun flavor text/origin stories.
[ ] Personal Pull Stats & Luck History: A stats tab showing pull breakdown by rarity/finish, best pull ever, longest dry streak, and pack history graph.

### v1.6 - Social, Events & Flex Systems

[ ] Wonder Pick: Spend BommelCoins or a daily token to pick 1 random face-down card from a recent pack another player just opened (powered by Supabase Realtime).
[ ] Global Community Goals & "Server Fever": Server-wide weekly milestones (e.g. "Open 5,000 packs together" or "Complete 200 trades") plus a shared bad-luck bar that triggers a 15-minute server-wide Holo/Bommel rate boost.
[ ] Limited-Time / Seasonal Cards & Event Packs: Cards only pullable during a specific window (Halloween, Christmas, April Fools, friend birthdays/anniversaries) with a seasonal tag.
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