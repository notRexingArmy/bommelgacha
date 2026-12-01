# Bommel Gacha — TODO

## FIXED STUFF / CHANGED STUFF (FOR CHANGELOG)



## KNOWN BUGS / CHANGES NEEDED


- move the storage for card images to cloudflare r2

  - create a github action cron worklow so it does a single GET request to the Supabase REST API so it counts as activity to prevent the 7-day inactivity from supabase



- nerf the daily quest rewards
- rework the dupe image detector completely, flags so many false cards and even the actual dupes he doesnt find

- [ ] More Mobile Support (iOS?)

- when using a larger menu width, the profile background is not accounted for properly and looks different to other widths

- add an admin panel option to change a quest specific reward or add new quests/delete quests


## Roadmap


### SHOP RELATED

- [ ] Flip `FEATURE_FLAGS.SHOP_PUBLIC_ENABLED` (`VITE_ENABLE_SHOP=true`) and `system_config.shop_enabled = true` when ready to publish the Shop (implemented & testable in Admin Debug Mode, gated off for v1.1).
- [ ] Add automated shop rotation schedule / admin rotation editor for `shop_items`.


### v1.3 — Minigames & Community Submissions
- Shop
  - [ ] Replace synthesized Web Audio placeholder tones in `src/services/soundService.ts` with custom `.ogg`/`.wav` sound effects (pack tear, card flip, rare pull, Mythical+ spotlight fanfare, UI click, trade accepted).
  - [ ] Add optional per-card audio clips (`cards.audio_path`) playback in `CardDetailModal`.

### v1.4 — Security, Infrastructure & Admin Analytics
- [ ] Short-lived signed URLs + Cloudflare R2 storage toggle.
- [ ] Anti-bot and anti-macro detection.
- [ ] Server-side RPC rate limiting (redeem codes, trade creation, bug reports, etc.).
- [ ] Real-time ban enforcement.

### v2.0
- [ ] Duels
- [ ] Different Types of Packs, so Event Packs and such
- [ ] Dungeons and Raids, fight with cards you unlocked to gain Coins and other Rewards
- [ ] Interactive 3D Display Binder
- [ ] Live Auction House
- [ ] Card Roulette, each player bets minimum 1 card up to 5 (needs to meet a quota like trading but 10% instead), and plays Russian Roulette, loser gets all the winnings

## Consideration

### Collection & Progression
- [ ] **Card Sets / Themes & Set Completion Rewards**: Group cards into sets (e.g. Season 1, Memes, Inside Jokes, Holiday) using `cards.set_id`; completing a set grants BommelCoins, a badge, or an exclusive banner/title.
- [ ] **Collection Milestones / Pass**: Automatic reward track for hitting unique card milestones (25, 50, 100, 250, 500 unique cards, or X Holo/Bommel cards) with cosmetics.
- [ ] **Packs**: Some cards can be in a pack tab, a pack can have a couple cards and if a player has all cards in a pack, that pack is marked as completed, and gives points/coins etc.
- [ ] **Card Tags & Lore**: Filterable tags on cards (e.g. Gaming, IRL, Classic, Cursed) plus optional fun flavor text/origin stories.
- [ ] **Personal Pull Stats & Luck History**: A stats tab showing pull breakdown by rarity/finish, best pull ever, longest dry streak, and pack history graph.

### Social & Community
- [ ] **Wonder Pick**: Spend BommelCoins or a daily token to pick 1 random face-down card from a recent pack another player just opened.
- [ ] **Global Community Goals**: Server-wide weekly milestones (e.g. "Open 5,000 packs together" or "Complete 200 trades") with a live Home screen progress bar that unlocks rewards for everyone.
- [ ] **Profile Guestbook / Reactions**: Let friends leave preset stickers or short reactions on profiles and showcase cards.
- [ ] **Gifting**: Send a free pack or card directly to a friend (pairs well with Birthday rewards).
- [ ] **Clubs / Squads**: Small friend groups with a shared squad leaderboard, squad badge, and group pull feed.

### Events & Retention
- [ ] **Limited-Time / Seasonal Cards & Event Packs**: Cards only pullable during a specific window (Halloween, Christmas, April Fools, anniversaries) with a seasonal tag.
- [ ] **Weekly Spotlight / Featured Card**: One rotating card per week with slightly boosted odds and a Home banner preview.
- [ ] **Daily Spin Wheel**: Free daily spin for small bonuses (extra pack, coins, temporary luck boost, or mystery ticket).

### Cosmetics & Flex
- [ ] **Custom Pack Skins**: Unlockable pack wrappers (Gold, Glitch, Neon, Retro) shown during the pack-opening animation.
- [ ] **Profile Titles**: Equipable text titles under usernames on the Leaderboard & Profile (e.g. "Bommel Hunter", "Master Trader", "Unluckiest Alive").
- [ ] **Showcase Pedestal / Flex Slot**: Dedicated spotlight slot on profiles for a player's single rarest pull with its `#Mint` badge.
- [ ] **Custom Card Frames / Sleeves**: Cosmetic sleeves/frames players can equip onto their favorite showcase cards.
- [ ] **Custom Pull-Announcement Themes**: Special chat/feed styling when a player pulls a Mythical+ or Bommel-finish card.

