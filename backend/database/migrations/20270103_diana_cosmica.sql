-- 2027-01-03 · Juego instantáneo 3D: Diana Cósmica 3D (Three.js + Rapier).
-- No crea tablas ni modifica relaciones: solo agrega la fila al catálogo.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('diana-cosmica', 'Diana Cósmica 3D', 'Apunta, lanza esferas de luz y derriba las dianas flotantes antes de que acabe el tiempo.', 'Mundo 3D', 1, 1, 'available', 'target', 'grape', 21)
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
