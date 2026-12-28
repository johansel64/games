-- 2026-12-30 · Primer juego instantáneo 2D (Phaser 4).
-- No crea tablas ni modifica relaciones: solo agrega la fila al catálogo.
-- El modo de juego se deriva del registro de motores PHP: sin motor de sala = instantáneo.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('carrera-nube', 'Carrera Nube', 'Corre, salta y planea entre cristales: un arcade original para toda la familia.', 'Arcade', 1, 1, 'available', 'rocket', 'sky', 17)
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
