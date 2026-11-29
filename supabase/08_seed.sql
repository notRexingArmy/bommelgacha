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
  ('back_starlight', 'Sternenlicht-Samt', 'Starlight Velvet', 'card_back', 300, '{"gradient":"linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #0f172a 100%)","border":"#818cf8","accent":"#c7d2fe","emblem":"✦"}'::jsonb, true),
  ('back_golden_crest', 'Goldenes Wappen', 'Golden Crest', 'card_back', 400, '{"gradient":"linear-gradient(135deg, #422006 0%, #713f12 50%, #1c1917 100%)","border":"#facc15","accent":"#fef08a","emblem":"♛"}'::jsonb, true),
  ('back_glitch_matrix', 'Glitch-Matrix', 'Glitch Matrix', 'card_back', 550, '{"gradient":"linear-gradient(135deg, #1f0a24 0%, #0a1f2e 50%, #0b0c11 100%)","border":"#ff0055","accent":"#00f0ff","emblem":"◈"}'::jsonb, true),
  ('frame_solar_ring', 'Sonnenring', 'Solar Ring', 'profile_frame', 400, '{"ringClass":"cosmetic-frame-solar","previewColor":"#f59e0b"}'::jsonb, true),
  ('frame_aurora_halo', 'Aurora-Halo', 'Aurora Halo', 'profile_frame', 650, '{"ringClass":"cosmetic-frame-aurora","previewColor":"#22d3ee"}'::jsonb, true),
  ('frame_glitch_pulse', 'Glitch-Rahmen', 'Glitch Frame', 'profile_frame', 750, '{"ringClass":"cosmetic-frame-glitch","previewColor":"#ff0055"}'::jsonb, true),
  ('name_rainbow_flow', 'Regenbogen-Fluss', 'Rainbow Flow', 'name_style', 600, '{"className":"cosmetic-name-rainbow","previewGradient":"linear-gradient(90deg,#f43f5e,#f59e0b,#10b981,#38bdf8,#a855f7)"}'::jsonb, true),
  ('name_molten_gold', 'Flüssiges Gold', 'Molten Gold', 'name_style', 500, '{"className":"cosmetic-name-gold","previewGradient":"linear-gradient(90deg,#fef08a,#f59e0b,#fffbeb,#d97706)"}'::jsonb, true),
  ('name_electric_cyan', 'Elektrisches Cyan', 'Electric Cyan', 'name_style', 500, '{"className":"cosmetic-name-cyber","previewGradient":"linear-gradient(90deg,#22d3ee,#818cf8,#f472b6,#22d3ee)"}'::jsonb, true),
  ('title_holo_hunter', 'Holo-Jäger', 'Holo Hunter', 'title', 250, '{"title_de":"Holo-Jäger","title_en":"Holo Hunter","color":"#38bdf8"}'::jsonb, true),
  ('title_bommel_baron', 'Bommel-Baron', 'Bommel Baron', 'title', 400, '{"title_de":"Bommel-Baron","title_en":"Bommel Baron","color":"#f472b6"}'::jsonb, true),
  ('title_rng_blessed', 'RNG-Gesegnet', 'RNG Blessed', 'title', 500, '{"title_de":"RNG-Gesegnet","title_en":"RNG Blessed","color":"#facc15"}'::jsonb, true),
  ('title_card_shark', 'Kartenhai', 'Card Shark', 'title', 300, '{"title_de":"Kartenhai","title_en":"Card Shark","color":"#34d399"}'::jsonb, true),
  ('sound_chiptune', 'Retro 8-Bit Soundpaket', 'Retro 8-Bit Sound Pack', 'sound_pack', 350, '{"soundTheme":"chiptune","accent":"#34d399"}'::jsonb, true),
  ('sound_crystal', 'Kristall-Harfe Soundpaket', 'Crystal Harp Sound Pack', 'sound_pack', 450, '{"soundTheme":"crystal","accent":"#38bdf8"}'::jsonb, true),
  ('sound_synthwave', 'Synthwave Soundpaket', 'Synthwave Sound Pack', 'sound_pack', 500, '{"soundTheme":"synthwave","accent":"#e879f9"}'::jsonb, true)
ON CONFLICT (slug) DO NOTHING;
