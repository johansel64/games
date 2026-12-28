-- 2027-01-04 · Juego instantáneo de plataformas 2D: Saltarín Estelar (Phaser 4).
-- No crea tablas ni modifica relaciones: solo agrega la fila al catálogo.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('saltarin-estelar', 'Saltarín Estelar', 'Salta entre plataformas flotantes, recoge estrellas y sube lo más alto que puedas en 60 segundos.', 'Arcade', 1, 1, 'available', 'star', 'mint', 22)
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
