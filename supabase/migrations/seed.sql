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
  ('divine', 'Göttlich', 'Divine', 1, 0.03000, true, 1000, 5000, true, true, false, 'rainbow_animated', '{"badgeBg":"#1f1235","badgeText":"#f5d0fe","accent":"#ec4899"}'::jsonb, true),
  ('special_edition', 'Sonderausgabe', 'Special Edition', 2, 0.05000, false, 750, 3000, true, true, true, 'lightning', '{"defaultColor":"#38bdf8","badgeBg":"#0c2538","badgeText":"#7dd3fc"}'::jsonb, true),
  ('mythical', 'Mythisch', 'Mythical', 3, 0.12000, false, 500, 1500, true, true, false, 'gradient_vertical', '{"topColor":"#9333ea","bottomColor":"#f97316","badgeBg":"#2b1330","badgeText":"#fdba74"}'::jsonb, true),
  ('legendary', 'Legendär', 'Legendary', 4, 0.35000, false, 250, 600, true, true, false, 'metallic_shine', '{"baseColor":"#eab308","shineColor":"#fef08a","badgeBg":"#2e2408","badgeText":"#fde047"}'::jsonb, true),
  ('thumbnails', 'Thumbnails', 'Thumbnails', 5, 1.45000, false, 50, 150, false, false, false, 'solid', '{"color":"#7f1d1d","badgeBg":"#360d14","badgeText":"#fda4af"}'::jsonb, true),
  ('epic', 'Episch', 'Epic', 6, 4.50000, false, 15, 50, false, false, false, 'solid', '{"color":"#9333ea","badgeBg":"#251138","badgeText":"#d8b4fe"}'::jsonb, true),
  ('rare', 'Selten', 'Rare', 7, 12.50000, false, 5, 20, false, false, false, 'solid', '{"color":"#2563eb","badgeBg":"#0f1f3d","badgeText":"#93c5fd"}'::jsonb, true),
  ('uncommon', 'Ungewöhnlich', 'Uncommon', 8, 26.00000, false, 3, 10, false, false, false, 'solid', '{"color":"#16a34a","badgeBg":"#0c2918","badgeText":"#86efac"}'::jsonb, true),
  ('common', 'Gewöhnlich', 'Common', 9, 55.00000, false, 1, 5, false, false, false, 'solid', '{"color":"#64748b","badgeBg":"#1e2530","badgeText":"#cbd5e1"}'::jsonb, true)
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