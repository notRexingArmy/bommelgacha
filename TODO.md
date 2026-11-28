# Bommel Gacha — TODO

## Immediate / v1.0 Launch

### Production Deployment & Release
- [ ] Generate Tauri v2 updater signing keypair and set `pubkey` in `src-tauri/tauri.conf.json` + GitHub Actions secrets.
- [ ] Set `VITE_DEV_MODE=false` for release builds and tag `v0.1.0` to trigger Windows NSIS & Linux installers.


add a game changelog tab for game updates under profile dropdown menu

---

## Roadmap

### v1.1 — Social, Retention & Live Events
- [ ] Discord webhooks for rare pulls.
- [ ] Enable public **Shop** (`Classic Pack` purchase + rotating cosmetics store) when ready for the Shop update.
- [ ] Wishlist cards (visible to other players so they know what you want to trade for, integrated into the trade menu as well).
- [ ] Daily quests & login streak system.
- [ ] Emoji reactions on the rare pull feed.
- [ ] Tiered badges.
- [ ] Live events (e.g. 2× HOLO weekend) with an active event banner on the Home screen.
- [ ] Add cosmetic equipping logic for profile frames and card sleeves.
- [ ] Implement profile badges/achievements display on `ProfilePage`.
- [ ] Replace synthesized Web Audio placeholder tones in `src/services/soundService.ts` with custom `.ogg`/`.wav` sound effects (pack tear, card flip, rare pull, Mythical+ spotlight fanfare, UI click, trade accepted).
- [ ] Add optional per-card audio clips (`cards.audio_path`) playback in `CardDetailModal`.

### v1.2 — Cosmetics, Fusion & Bounty Board
- [ ] Rotating cosmetic shop:
  - [ ] Pack wrapper skins.
  - [ ] Card-back skins.
  - [ ] Profile frames & animated name styles.
  - [ ] Custom titles.
  - [ ] Custom reveal sound packs.
- [ ] Card Fusion:
  - [ ] Tier trade-up: fuse 8–10 duplicates of one rarity (including traded duplicates) into 1 random card of a higher rarity tier (capped at Mythical).
  - [ ] Finish upgrade: combine 5–10 normal copies of the same card + BommelCoin for a chance to upgrade to HOLO (and later BOMMEL and above).
- [ ] Bounty Board:
  - [ ] Allow players to post bounties (e.g. 300 BommelCoin + 1 Mythical) for a specific card so other players can fulfill the trade.

### v1.3 — Minigames & Community Submissions
- [ ] Duel system (inspired by Demon Gacha?).
- [ ] Daily **"Guess the Card"**:
  - [ ] Once per day, shows a zoomed-in, pixelated card from the Index.
  - [ ] 5 tries total; each wrong guess zooms out and sharpens the image.
  - [ ] Autocomplete text input supporting rank lookup (so players don't need to recall full names from memory).
  - [ ] Trivia streak badge.
- [ ] **"Higher or Lower"** minigame (no-reward casual mode guessing if the next card is ranked higher or lower than the previous one).
- [ ] In-app community card submission box.

### v1.4 — Security, Infrastructure & Admin Analytics
- [ ] Encrypted local image cache.
- [ ] Short-lived signed URLs + Cloudflare R2 storage toggle.
- [ ] Anti-bot and anti-macro detection.
- [ ] Server-side RPC rate limiting (redeem codes, trade creation, bug reports, etc.).
- [ ] Real-time ban enforcement.
- [ ] Admin economy dashboard (total BommelCoin in circulation, rarest unpulled cards, most traded cards, luckiest/unluckiest users).
- [ ] Auto-updater.

### v2.0
- [ ] TBD