-- Migración para instalaciones existentes (Hostinger / bases ya creadas).
-- Añade los campos de modos de juego y configuración por sala.
-- No es necesario ejecutarla en instalaciones nuevas: schema.sql ya incluye estas columnas.

ALTER TABLE rooms
  ADD COLUMN mode VARCHAR(20) NOT NULL DEFAULT 'individual' AFTER status,
  ADD COLUMN mode_config JSON NULL AFTER mode,
  ADD COLUMN settings JSON NULL AFTER mode_config;

ALTER TABLE room_players
  ADD COLUMN team TINYINT UNSIGNED NULL AFTER role;
