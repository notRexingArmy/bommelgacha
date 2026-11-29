# Bommel Gacha — TODO

## KNOWN BUGS / CHANGES NEEDED

- [ ] Favourited Cards on a profile should be displayed as the rarest to least rarest (in terms of rank placement!)
- [ ] Add an easy way to change to my alt account for testing purposes
  - [ ] Add an option to make an account basically fully invisible to other people, as in they dont show on leaderboard, on the owner tab of cards etc.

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
- [ ] When uploading an image, checks for if that image was already posted once (could be a different name tho, so metadata comparison or smth?), also gives warning in adminpanel if already existing card dupes exist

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
