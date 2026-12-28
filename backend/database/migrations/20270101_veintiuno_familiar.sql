-- 2027-01-01 · Juego instantáneo de cartas: Veintiuno Familiar (recreativo, sin apuestas).
-- No crea tablas ni modifica relaciones: solo agrega la fila al catálogo.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('veintiuno-familiar', 'Veintiuno Familiar', 'Pide carta, plántate y desafía a la banca sin pasarte de 21.', 'Familiares', 1, 1, 'available', 'spade', 'rose', 19)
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
