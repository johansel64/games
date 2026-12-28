-- 2026-12-31 · Primer juego instantáneo 3D (Three.js + Rapier).
-- No crea tablas ni modifica relaciones: solo agrega la fila al catálogo.
-- Al no existir un motor PHP con este slug, la API lo expone como play_mode = instant.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('circuito-neon', 'Circuito Neón 3D', 'Pilota por una autopista de neón, esquiva muros y recoge orbes de energía.', 'Mundo 3D', 1, 1, 'available', 'orbit', 'grape', 18)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  category = VALUES(category),
  min_players = VALUES(min_players),
  max_players = VALUES(max_players),
  status = VALUES(status),
  icon = VALUES(icon),
  theme = VALUES(theme),
  sort_order = VALUES(sort_order);
