-- 2026-12-28 · Ajedrez completo con IA y Buscaminas competitivo.
-- Los estados se guardan en game_sessions.state; no hacen falta tablas nuevas.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('ajedrez', 'Ajedrez', 'Jaque, estrategia y mate: el duelo clásico con reglas completas.', 'Estrategia', 2, 2, 'available', 'crown', 'sun', 15),
  ('buscaminas', 'Buscaminas', 'Compite por limpiar el campo: revela con cuidado y encuentra todas las casillas seguras.', 'Estrategia', 2, 8, 'available', 'bomb', 'mint', 16)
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
