INSERT INTO public.system_config (id, catalog_version, pack_cap, pack_regen_seconds)
VALUES (1, 1, 10, 600)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pack_types (slug, name_de, name_en, cards_per_pack, coin_price, is_active)
VALUES ('classic', 'Klassik-Pack', 'Classic Pack', 3, 100, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.rarities (
  slug, name_de, name_en, sort_order, drop_rate, use_individual_card_weights,
  base_dismantle_coins, base_point_value, triggers_announcement, triggers_custom_reveal,
  allow_per_card_border_color, border_effect_type, style_config, is_active
) VALUES
  ('divine', 'Göttlich', 'Divine', 1, 0.02976, true, 1000, 5000, true, true, false, 'rainbow_animated', '{"badgeBg":"#1f1235","badgeText":"#f5d0fe","accent":"#ec4899"}'::jsonb, true),
  ('special_edition', 'Sonderausgabe', 'Special Edition', 2, 0.07000, false, 750, 3000, true, true, true, 'lightning', '{"defaultColor":"#38bdf8","badgeBg":"#0c2538","badgeText":"#7dd3fc"}'::jsonb, true),
  ('mythical', 'Mythisch', 'Mythical', 3, 0.28000, false, 500, 1500, true, true, false, 'gradient_vertical', '{"topColor":"#9333ea","bottomColor":"#f97316","badgeBg":"#2b1330","badgeText":"#fdba74"}'::jsonb, true),
  ('legendary', 'Legendär', 'Legendary', 4, 0.85000, false, 250, 600, true, true, false, 'metallic_shine', '{"baseColor":"#eab308","shineColor":"#fef08a","badgeBg":"#2e2408","badgeText":"#fde047"}'::jsonb, true),
  ('thumbnails', 'Thumbnails', 'Thumbnails', 5, 1.70000, false, 50, 150, false, false, false, 'solid', '{"color":"#7f1d1d","badgeBg":"#360d14","badgeText":"#fda4af"}'::jsonb, true),
  ('epic', 'Episch', 'Epic', 6, 5.80000, false, 15, 50, false, false, false, 'solid', '{"color":"#9333ea","badgeBg":"#251138","badgeText":"#d8b4fe"}'::jsonb, true),
  ('rare', 'Selten', 'Rare', 7, 13.50000, false, 5, 20, false, false, false, 'solid', '{"color":"#2563eb","badgeBg":"#0f1f3d","badgeText":"#93c5fd"}'::jsonb, true),
  ('uncommon', 'Ungewöhnlich', 'Uncommon', 8, 26.50000, false, 3, 10, false, false, false, 'solid', '{"color":"#16a34a","badgeBg":"#0c2918","badgeText":"#86efac"}'::jsonb, true),
  ('common', 'Gewöhnlich', 'Common', 9, 51.27024, false, 1, 5, false, false, false, 'solid', '{"color":"#64748b","badgeBg":"#1e2530","badgeText":"#cbd5e1"}'::jsonb, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.finish_variants (
  slug, name_de, name_en, tier_order, upgrade_chance, point_multiplier,
  dismantle_multiplier, badge_label_de, badge_label_en, effect_type,
  style_config, show_in_stats, is_active
) VALUES
  ('normal', 'Normal', 'Normal', 0, 1.00000, 1.00, 1.00, NULL, NULL, 'none', '{}'::jsonb, false, true),
  ('holo', 'Holo', 'Holo', 1, 0.10000, 2.00, 2.00, '✦ HOLO', '✦ HOLO', 'holo_rainbow', '{"sheenOpacity":0.45}'::jsonb, true, true),
  ('bommel', 'Bommel', 'Bommel', 2, 0.10000, 3.00, 5.00, 'BOMMEL', 'BOMMEL', 'glitch', '{"primary":"#ff0055","secondary":"#00f0ff","scanlineOpacity":0.25}'::jsonb, true, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.shop_items (
  slug, name_de, name_en, category, coin_price, asset_config, is_active
) VALUES
  ('pack_obsidian_gold', 'Obsidian Gold', 'Obsidian Gold', 'pack_wrapper', 350, '{"gradient":"linear-gradient(180deg, #272014 0%, #16130d 55%, #0d0b08 100%)","border":"#f59e0b","accent":"#fbbf24","label":"OBSIDIAN EDITION"}'::jsonb, true),
  ('pack_neon_cyber', 'Neon Cyber', 'Neon Cyber', 'pack_wrapper', 450, '{"gradient":"linear-gradient(180deg, #1b1035 0%, #0d1d33 55%, #080d1a 100%)","border":"#22d3ee","accent":"#e879f9","label":"CYBER SERIES"}'::jsonb, true),
  ('pack_crimson_royal', 'Königliches Karmin', 'Crimson Royal', 'pack_wrapper', 500, '{"gradient":"linear-gradient(180deg, #3b0d17 0%, #240910 55%, #120508 100%)","border":"#fb7185","accent":"#fda4af","label":"ROYAL SERIES"}'::jsonb, true),
  ('pack_emerald_vault', 'Smaragd-Tresor', 'Emerald Vault', 'pack_wrapper', 400, '{"gradient":"linear-gradient(180deg, #063b29 0%, #05261c 55%, #031510 100%)","border":"#10b981","accent":"#6ee7b7","label":"EMERALD VAULT"}'::jsonb, true),
  ('pack_frost_glacier', 'Gletscher-Frost', 'Frost Glacier', 'pack_wrapper', 420, '{"gradient":"linear-gradient(180deg, #0c2d48 0%, #0a1f36 55%, #061221 100%)","border":"#38bdf8","accent":"#bae6fd","label":"FROST GLACIER"}'::jsonb, true),
  ('pack_void_eclipse', 'Schatten-Finsternis', 'Void Eclipse', 'pack_wrapper', 550, '{"gradient":"linear-gradient(180deg, #24103a 0%, #130824 55%, #080312 100%)","border":"#a855f7","accent":"#d8b4fe","label":"VOID ECLIPSE"}'::jsonb, true),
  ('pack_solar_inferno', 'Solar-Inferno', 'Solar Inferno', 'pack_wrapper', 520, '{"gradient":"linear-gradient(180deg, #431407 0%, #2b0c05 55%, #160603 100%)","border":"#f97316","accent":"#fde047","label":"SOLAR INFERNO"}'::jsonb, true),
  ('pack_sakura_velvet', 'Sakura-Samt', 'Sakura Velvet', 'pack_wrapper', 450, '{"gradient":"linear-gradient(180deg, #3b102c 0%, #240a1d 55%, #140511 100%)","border":"#f472b6","accent":"#fbcfe8","label":"SAKURA VELVET"}'::jsonb, true),
  ('pack_holo_prism', 'Prisma-Folie', 'Prism Foil', 'pack_wrapper', 650, '{"gradient":"linear-gradient(180deg, #163042 0%, #2c1638 50%, #0d2b24 100%)","border":"#a5f3fc","accent":"#f0abfc","label":"PRISM FOIL"}'::jsonb, true),
  ('back_starlight', 'Sternenlicht-Samt', 'Starlight Velvet', 'card_back', 300, '{"gradient":"linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #0f172a 100%)","border":"#818cf8","accent":"#c7d2fe","emblem":"✦"}'::jsonb, true),
  ('back_golden_crest', 'Goldenes Wappen', 'Golden Crest', 'card_back', 400, '{"gradient":"linear-gradient(135deg, #422006 0%, #713f12 50%, #1c1917 100%)","border":"#facc15","accent":"#fef08a","emblem":"♛"}'::jsonb, true),
  ('back_glitch_matrix', 'Glitch-Matrix', 'Glitch Matrix', 'card_back', 550, '{"gradient":"linear-gradient(135deg, #1f0a24 0%, #0a1f2e 50%, #0b0c11 100%)","border":"#ff0055","accent":"#00f0ff","emblem":"◈"}'::jsonb, true),
  ('back_emerald_rune', 'Smaragd-Rune', 'Emerald Rune', 'card_back', 350, '{"gradient":"linear-gradient(135deg, #064e3b 0%, #065f46 50%, #052e16 100%)","border":"#10b981","accent":"#6ee7b7","emblem":"❖"}'::jsonb, true),
  ('back_crimson_sigil', 'Karmin-Siegel', 'Crimson Sigil', 'card_back', 420, '{"gradient":"linear-gradient(135deg, #450a0a 0%, #7f1d1d 50%, #1f0505 100%)","border":"#f43f5e","accent":"#fda4af","emblem":"♦"}'::jsonb, true),
  ('back_frost_shard', 'Eissplitter', 'Frost Shard', 'card_back', 380, '{"gradient":"linear-gradient(135deg, #0c4a6e 0%, #0369a1 50%, #082f49 100%)","border":"#38bdf8","accent":"#e0f2fe","emblem":"❄"}'::jsonb, true),
  ('back_void_eclipse', 'Finsternis-Siegel', 'Void Eclipse', 'card_back', 550, '{"gradient":"linear-gradient(135deg, #2e1065 0%, #1e1b4b 50%, #090517 100%)","border":"#a855f7","accent":"#e9d5ff","emblem":"☾"}'::jsonb, true),
  ('back_solar_flare', 'Sonnensturm', 'Solar Flare', 'card_back', 480, '{"gradient":"linear-gradient(135deg, #431407 0%, #9a3412 50%, #1c0a03 100%)","border":"#fb923c","accent":"#fef08a","emblem":"☀"}'::jsonb, true),
  ('back_sakura_crest', 'Sakura-Wappen', 'Sakura Crest', 'card_back', 400, '{"gradient":"linear-gradient(135deg, #500724 0%, #831843 50%, #1f0614 100%)","border":"#f472b6","accent":"#fbcfe8","emblem":"✿"}'::jsonb, true),
  ('frame_solar_ring', 'Sonnenring', 'Solar Ring', 'profile_frame', 400, '{"ringClass":"cosmetic-frame-solar","previewColor":"#f59e0b"}'::jsonb, true),
  ('frame_aurora_halo', 'Aurora-Halo', 'Aurora Halo', 'profile_frame', 650, '{"ringClass":"cosmetic-frame-aurora","previewColor":"#22d3ee"}'::jsonb, true),
  ('frame_glitch_pulse', 'Glitch-Rahmen', 'Glitch Frame', 'profile_frame', 750, '{"ringClass":"cosmetic-frame-glitch","previewColor":"#00f5ff"}'::jsonb, true),
  ('frame_inferno_ring', 'Inferno-Ring', 'Inferno Ring', 'profile_frame', 550, '{"ringClass":"cosmetic-frame-inferno","previewColor":"#f97316"}'::jsonb, true),
  ('frame_frost_crystal', 'Frost-Kristall', 'Frost Crystal', 'profile_frame', 500, '{"ringClass":"cosmetic-frame-frost","previewColor":"#38bdf8"}'::jsonb, true),
  ('frame_emerald_matrix', 'Smaragd-Impuls', 'Emerald Pulse', 'profile_frame', 450, '{"ringClass":"cosmetic-frame-emerald","previewColor":"#10b981"}'::jsonb, true),
  ('frame_void_eclipse', 'Finsternis-Ring', 'Void Eclipse', 'profile_frame', 800, '{"ringClass":"cosmetic-frame-eclipse","previewColor":"#a855f7"}'::jsonb, true),
  ('frame_prism_spectrum', 'Prisma-Spektrum', 'Prism Spectrum', 'profile_frame', 850, '{"ringClass":"cosmetic-frame-prism","previewColor":"#ec4899"}'::jsonb, true),
  ('frame_sakura_bloom', 'Sakura-Blüte', 'Sakura Bloom', 'profile_frame', 500, '{"ringClass":"cosmetic-frame-sakura","previewColor":"#f472b6"}'::jsonb, true),
  ('name_rainbow_flow', 'Prismatischer Fluss (Animiert)', 'Prismatic Flow (Animated)', 'name_style', 600, '{"className":"cosmetic-name-rainbow","previewGradient":"linear-gradient(90deg,#f43f5e,#f59e0b,#10b981,#38bdf8,#a855f7)"}'::jsonb, true),
  ('name_molten_gold', 'Flüssiges Gold (Animiert)', 'Molten Gold (Animated)', 'name_style', 500, '{"className":"cosmetic-name-gold","previewGradient":"linear-gradient(90deg,#fde047,#f59e0b,#fffbeb,#d97706)"}'::jsonb, true),
  ('name_electric_cyan', 'Cyber-Impuls (Animiert)', 'Cyber Pulse (Animated)', 'name_style', 500, '{"className":"cosmetic-name-cyber","previewGradient":"linear-gradient(90deg,#22d3ee,#818cf8,#f472b6,#22d3ee)"}'::jsonb, true),
  ('name_glitch_rgb', 'RGB-Glitch (Animiert)', 'RGB Glitch (Animated)', 'name_style', 750, '{"className":"cosmetic-name-glitch","previewGradient":"linear-gradient(90deg,#ff0055,#e2e8f0,#00f0ff)"}'::jsonb, true),
  ('name_inferno_ember', 'Inferno-Flamme (Animiert)', 'Inferno Flame (Animated)', 'name_style', 650, '{"className":"cosmetic-name-fire","previewGradient":"linear-gradient(90deg,#fef08a,#f97316,#dc2626,#fbbf24)"}'::jsonb, true),
  ('name_holo_prism', 'Holo-Prisma (Animiert)', 'Holo Prism (Animated)', 'name_style', 700, '{"className":"cosmetic-name-holo","previewGradient":"linear-gradient(90deg,#a5f3fc,#f0abfc,#fde68a,#6ee7b7)"}'::jsonb, true),
  ('sound_chiptune', 'Retro 8-Bit Soundpaket', 'Retro 8-Bit Sound Pack', 'sound_pack', 350, '{"soundTheme":"chiptune","accent":"#34d399"}'::jsonb, true),
  ('sound_crystal', 'Kristall-Harfe Soundpaket', 'Crystal Harp Sound Pack', 'sound_pack', 450, '{"soundTheme":"crystal","accent":"#38bdf8"}'::jsonb, true),
  ('sound_synthwave', 'Synthwave Soundpaket', 'Synthwave Sound Pack', 'sound_pack', 500, '{"soundTheme":"synthwave","accent":"#e879f9"}'::jsonb, true),
  ('sound_arcade', 'Arcade-Coin Soundpaket', 'Arcade Coin Sound Pack', 'sound_pack', 400, '{"soundTheme":"arcade","accent":"#facc15"}'::jsonb, true),
  ('sound_orchestral', 'Orchester-Fanfare Soundpaket', 'Orchestral Fanfare Sound Pack', 'sound_pack', 550, '{"soundTheme":"orchestral","accent":"#fb923c"}'::jsonb, true),
  ('sound_lofi', 'Lo-Fi Chill Soundpaket', 'Lo-Fi Chill Sound Pack', 'sound_pack', 450, '{"soundTheme":"lofi","accent":"#a78bfa"}'::jsonb, true),
  ('sound_cyberpunk', 'Cyberpunk-Neon Soundpaket', 'Cyberpunk Neon Sound Pack', 'sound_pack', 550, '{"soundTheme":"cyberpunk","accent":"#00f5ff"}'::jsonb, true),
  ('sound_zen', 'Zen-Glocken Soundpaket', 'Zen Chimes Sound Pack', 'sound_pack', 480, '{"soundTheme":"zen","accent":"#6ee7b7"}'::jsonb, true)
ON CONFLICT (slug) DO NOTHING;
