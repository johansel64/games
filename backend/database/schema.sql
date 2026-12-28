-- Game Hub · Esquema de base de datos
-- Compatible con MySQL 8.x / MariaDB 10.6+ (InnoDB, utf8mb4).
-- Importar sobre una base de datos ya creada; este archivo no crea ni selecciona la base.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS games (
  id TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(40) NOT NULL,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(180) NOT NULL,
  category VARCHAR(40) NOT NULL,
  min_players TINYINT UNSIGNED NOT NULL,
  max_players TINYINT UNSIGNED NOT NULL,
  status ENUM('available', 'coming_soon') NOT NULL DEFAULT 'coming_soon',
  icon VARCHAR(40) NOT NULL,
  theme VARCHAR(20) NOT NULL DEFAULT 'coral',
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_games_slug (slug),
  KEY idx_games_status_order (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guest_players (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  token_hash CHAR(64) NOT NULL,
  nickname VARCHAR(20) NOT NULL,
  avatar VARCHAR(20) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guest_token_hash (token_hash),
  KEY idx_guest_last_seen (last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rooms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  game_id TINYINT UNSIGNED NOT NULL,
  host_guest_id BIGINT UNSIGNED NOT NULL,
  status ENUM('lobby', 'playing', 'finished', 'closed') NOT NULL DEFAULT 'lobby',
  mode VARCHAR(20) NOT NULL DEFAULT 'individual',
  mode_config JSON NULL,
  settings JSON NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  closed_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rooms_code (code),
  KEY idx_rooms_status_expires (status, expires_at),
  KEY idx_rooms_expires (expires_at),
  CONSTRAINT fk_rooms_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rooms_host FOREIGN KEY (host_guest_id) REFERENCES guest_players (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_players (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id BIGINT UNSIGNED NOT NULL,
  guest_id BIGINT UNSIGNED NOT NULL,
  nickname VARCHAR(20) NOT NULL,
  avatar VARCHAR(20) NOT NULL,
  role ENUM('host', 'player') NOT NULL DEFAULT 'player',
  team TINYINT UNSIGNED NULL,
  status ENUM('active', 'left', 'kicked') NOT NULL DEFAULT 'active',
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  left_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_room_guest (room_id, guest_id),
  KEY idx_room_players_room_status (room_id, status),
  KEY idx_room_players_guest (guest_id),
  CONSTRAINT fk_room_players_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_room_players_guest FOREIGN KEY (guest_id) REFERENCES guest_players (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id BIGINT UNSIGNED NOT NULL,
  game_id TINYINT UNSIGNED NOT NULL,
  round_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('active', 'finished', 'cancelled') NOT NULL DEFAULT 'active',
  state JSON NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_session_room_round (room_id, round_number),
  KEY idx_sessions_room_status (room_id, status),
  CONSTRAINT fk_sessions_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_sessions_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_moves (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  room_player_id BIGINT UNSIGNED NULL,
  move_seq INT UNSIGNED NOT NULL,
  client_move_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  type VARCHAR(32) NOT NULL,
  payload JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_move_idempotency (session_id, client_move_id),
  UNIQUE KEY uq_move_seq (session_id, move_seq),
  KEY idx_moves_session (session_id),
  KEY idx_moves_player (room_player_id),
  CONSTRAINT fk_moves_session FOREIGN KEY (session_id) REFERENCES game_sessions (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_moves_player FOREIGN KEY (room_player_id) REFERENCES room_players (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_results (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  room_id BIGINT UNSIGNED NOT NULL,
  room_player_id BIGINT UNSIGNED NULL,
  guest_id BIGINT UNSIGNED NULL,
  nickname VARCHAR(20) NOT NULL,
  avatar VARCHAR(20) NOT NULL,
  score INT NOT NULL DEFAULT 0,
  position TINYINT UNSIGNED NOT NULL DEFAULT 1,
  outcome ENUM('win', 'draw', 'loss') NOT NULL DEFAULT 'loss',
  details JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_result_session_player (session_id, room_player_id),
  KEY idx_results_room (room_id),
  KEY idx_results_session_position (session_id, position),
  CONSTRAINT fk_results_session FOREIGN KEY (session_id) REFERENCES game_sessions (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_results_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_results_player FOREIGN KEY (room_player_id) REFERENCES room_players (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_results_guest FOREIGN KEY (guest_id) REFERENCES guest_players (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_reactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id BIGINT UNSIGNED NOT NULL,
  room_player_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('emoji', 'quick') NOT NULL,
  content VARCHAR(40) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_reactions_room_id (room_id, id),
  KEY idx_reactions_player (room_player_id),
  CONSTRAINT fk_reactions_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reactions_player FOREIGN KEY (room_player_id) REFERENCES room_players (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_questions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id BIGINT UNSIGNED NOT NULL,
  created_by_player_id BIGINT UNSIGNED NOT NULL,
  prompt VARCHAR(180) NOT NULL,
  options JSON NOT NULL,
  correct_index TINYINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_questions_room (room_id),
  CONSTRAINT fk_questions_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_questions_player FOREIGN KEY (created_by_player_id) REFERENCES room_players (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  window_started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (rate_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Catálogo de juegos. Los juegos "coming_soon" se muestran en la página principal
-- sin botón de inicio. Bingo familiar es un juego recreativo sin apuestas.
INSERT INTO games (slug, name, description, category, min_players, max_players, status, icon, theme, sort_order) VALUES
  ('tres-en-raya', 'Tres en raya', 'El clásico duelo de X y O. Tres en línea y a celebrar.', 'Competitivos', 2, 2, 'available', 'grid-3x3', 'coral', 1),
  ('cuatro-en-linea', 'Cuatro en línea', 'Suelta tus fichas, conecta cuatro y gana la partida.', 'Competitivos', 2, 2, 'available', 'columns-3', 'sun', 2),
  ('memoria', 'Memoria', 'Encuentra las parejas escondidas y suma más que nadie.', 'Familiares', 2, 4, 'available', 'layout-grid', 'mint', 3),
  ('piedra-papel-tijera', 'Piedra, papel o tijera', 'Todos eligen a la vez. El que más rondas gane, celebra.', 'Familiares', 2, 6, 'available', 'hand', 'sky', 4),
  ('trivia-familiar', 'Trivia familiar', 'Preguntas divertidas, respuestas rápidas y puntos para compartir.', 'Trivia y conocimiento', 2, 8, 'available', 'brain', 'grape', 5),
  ('dibuja-y-adivina', 'Dibuja y adivina', 'Dibuja una palabra y adivina las de los demás. Risas garantizadas.', 'Fiesta y reuniones', 2, 8, 'available', 'pencil', 'rose', 6),
  ('adivina-quien', 'Adivina quién', 'Haz preguntas, descarta personajes y descubre el secreto.', 'Estrategia', 2, 2, 'available', 'search', 'sky', 7),
  ('damas', 'Damas', 'Mueve, salta, come fichas y corona a tu reina.', 'Estrategia', 2, 2, 'available', 'circle-dot', 'sun', 8),
  ('palabras', 'Palabras encadenadas', 'Una palabra lleva a la otra. ¿Quién se queda sin ideas?', 'Palabras', 2, 6, 'available', 'spell-check', 'grape', 9),
  ('quien-soy', '¿Quién soy?', 'Pregunta, descarta y descubre tu personaje secreto.', 'Fiesta y reuniones', 2, 8, 'available', 'user-round', 'grape', 10),
  ('charadas', 'Charadas', 'Actúa sin hablar y adivina las palabras antes de que acabe el tiempo.', 'Fiesta y reuniones', 2, 8, 'available', 'drama', 'sun', 11),
  ('telefono-descompuesto', 'Teléfono descompuesto', 'Una frase se vuelve dibujo y el dibujo otra frase. ¿Qué sale al final?', 'Fiesta y reuniones', 3, 8, 'available', 'phone', 'rose', 12),
  ('ahorcado', 'Ahorcado', 'Descubre la palabra letra por letra antes de quedarte sin intentos.', 'Palabras', 2, 6, 'available', 'puzzle', 'sky', 13),
  ('bingo-familiar', 'Bingo familiar', 'Canta números, marca tu cartón y grita ¡BINGO! en familia.', 'Fiesta y reuniones', 2, 8, 'available', 'ticket', 'grape', 14),
  ('ajedrez', 'Ajedrez', 'Jaque, estrategia y mate: el duelo clásico con reglas completas.', 'Estrategia', 2, 2, 'available', 'crown', 'sun', 15),
  ('buscaminas', 'Buscaminas', 'Juega en solitario o compite limpiando el campo. Elige entre tres dificultades.', 'Estrategia', 1, 8, 'available', 'bomb', 'mint', 16),
  ('carrera-nube', 'Carrera Nube', 'Corre, salta y planea entre cristales: un arcade original para toda la familia.', 'Arcade', 1, 1, 'available', 'rocket', 'sky', 17),
  ('circuito-neon', 'Circuito Neón 3D', 'Pilota por una autopista de neón, esquiva muros y recoge orbes de energía.', 'Mundo 3D', 1, 1, 'available', 'orbit', 'grape', 18),
  ('veintiuno-familiar', 'Veintiuno Familiar', 'Pide carta, plántate y desafía a la banca sin pasarte de 21.', 'Familiares', 1, 1, 'available', 'spade', 'rose', 19),
  ('memoria-galactica', 'Memoria Galáctica', 'Encuentra las 8 parejas espaciales antes de que se acabe el tiempo.', 'Familiares', 1, 1, 'available', 'brain', 'sky', 20),
  ('diana-cosmica', 'Diana Cósmica 3D', 'Apunta, lanza esferas de luz y derriba las dianas flotantes antes de que acabe el tiempo.', 'Mundo 3D', 1, 1, 'available', 'target', 'grape', 21),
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
