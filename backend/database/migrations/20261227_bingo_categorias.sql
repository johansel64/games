-- 2026-12-27 · Bingo familiar (recreativo) y nueva taxonomía de categorías del catálogo.
-- No modifica la estructura de tablas existentes: reutiliza game_sessions/game_moves/game_results y rooms.settings.

INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('bingo-familiar', 'Bingo familiar', 'Canta números, marca tu cartón y grita ¡BINGO! en familia.', 'Fiesta y reuniones', 2, 8, 'available', 'ticket', 'grape', 14)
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

UPDATE games SET category = CASE slug
  WHEN 'tres-en-raya' THEN 'Competitivos'
  WHEN 'cuatro-en-linea' THEN 'Competitivos'
  WHEN 'memoria' THEN 'Familiares'
  WHEN 'piedra-papel-tijera' THEN 'Familiares'
  WHEN 'trivia-familiar' THEN 'Trivia y conocimiento'
  WHEN 'dibuja-y-adivina' THEN 'Fiesta y reuniones'
  WHEN 'adivina-quien' THEN 'Estrategia'
  WHEN 'damas' THEN 'Estrategia'
  WHEN 'palabras' THEN 'Palabras'
  WHEN 'quien-soy' THEN 'Fiesta y reuniones'
  WHEN 'charadas' THEN 'Fiesta y reuniones'
  WHEN 'telefono-descompuesto' THEN 'Fiesta y reuniones'
  WHEN 'ahorcado' THEN 'Palabras'
  WHEN 'bingo-familiar' THEN 'Fiesta y reuniones'
  ELSE category
END
WHERE slug IN (
  'tres-en-raya', 'cuatro-en-linea', 'memoria', 'piedra-papel-tijera',
  'trivia-familiar', 'dibuja-y-adivina', 'adivina-quien', 'damas',
  'palabras', 'quien-soy', 'charadas', 'telefono-descompuesto',
  'ahorcado', 'bingo-familiar'
);
