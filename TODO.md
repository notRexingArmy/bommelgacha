# Bommel Gacha — TODO

## FIXED STUFF / CHANGED STUFF (FOR CHANGELOG)



## KNOWN BUGS / CHANGES NEEDED

- add a bommel picture at the bottom left of bommel finishes


## Roadmap

### SHOP RELATED

- [ ] Flip `FEATURE_FLAGS.SHOP_PUBLIC_ENABLED` (`VITE_ENABLE_SHOP=true`) and `system_config.shop_enabled = true` when ready to publish the Shop (implemented & testable in Admin Debug Mode, gated off for v1.1).
- [ ] Add automated shop rotation schedule / admin rotation editor for `shop_items`.


### v1.2 — Cosmetics, Fusion & Bounty Board
- [ ] Card Fusion:
  - [ ] Tier trade-up: fuse 8–10 duplicates of one rarity (including traded duplicates) into 1 random card of a higher rarity tier (capped at Mythical).
  - [ ] Finish upgrade: combine 5–10 normal copies of the same card + BommelCoin for a chance to upgrade to HOLO (and later BOMMEL and above).
- [ ] Bounty Board:
  - [ ] Allow players to post bounties (e.g. 300 BommelCoin + 1 Mythical) for a specific card so other players can fulfill the trade.
- [ ] Replace synthesized Web Audio placeholder tones in `src/services/soundService.ts` with custom `.ogg`/`.wav` sound effects (pack tear, card flip, rare pull, Mythical+ spotlight fanfare, UI click, trade accepted).
- [ ] Add optional per-card audio clips (`cards.audio_path`) playback in `CardDetailModal`.
- [ ] Daily/Weekly Quests
- [ ] Live events (e.g. 2× HOLO weekend) with an active event banner on the Home screen.
- [x] Option to add cards ingame, request cards
  - admin has to confirm it, can change aspects of it still, like name, rarity etc (make a Helper Role that can access this as well, but it logs accepted cards, when they were accepted and by whom)
- [ ] Rare Pulls webhook for discord


### v1.3 — Minigames & Community Submissions
- [ ] Daily **"Guess the Card"**:
  - [ ] Once per day, shows a zoomed-in, pixelated card from the Index.
  - [ ] 5 tries total; each wrong guess zooms out and sharpens the image.
  - [ ] Autocomplete text input supporting rank lookup (so players don't need to recall full names from memory).
  - [ ] Trivia streak badge.
- [ ] **"Higher or Lower"** minigame (no-reward casual mode guessing if the next card is ranked higher or lower than the previous one).
- [ ] In-app community card submission box.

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
- [ ] Cross-Platform Support (Android + iOS) with Push Notifications
- [ ] More Search Options in Leaderboard, filter by most packs opened etc.
- [ ] Card Roulette, each player bets minimum 1 card up to 5 (needs to meet a quota like trading but 10% instead), and plays Russian Roulette, loser gets all the winnings
