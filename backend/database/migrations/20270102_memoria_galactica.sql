-- 2027-01-02 · Juego instantáneo de memoria 2D: Memoria Galáctica (Phaser 4).
-- No crea tablas ni modifica relaciones: solo agrega la fila al catálogo.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('memoria-galactica', 'Memoria Galáctica', 'Encuentra las 8 parejas espaciales antes de que se acabe el tiempo.', 'Familiares', 1, 1, 'available', 'brain', 'sky', 20)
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
