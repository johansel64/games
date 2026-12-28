-- 2026-12-29 · Permite iniciar Buscaminas con una persona y describe las dificultades.
UPDATE games
SET
  description = 'Juega en solitario o compite limpiando el campo. Elige entre tres dificultades.',
  min_players = 1,
  max_players = 8
WHERE slug = 'buscaminas';
