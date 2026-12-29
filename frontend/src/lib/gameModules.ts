import type { Game, GamePlayMode } from '../types';

export type GameEngineId = 'react' | 'phaser' | 'three';
export type GameDimension = 'tablero' | '2D' | '3D' | 'fiesta' | 'cartas';
export type GameControl = 'touch' | 'keyboard' | 'mouse';

export interface GameModuleMetadata {
  engine: GameEngineId;
  dimension: GameDimension;
  controls: GameControl[];
  tags: string[];
  instructions?: string[];
  badge?: string;
}

const ROOM_TAGS: Record<string, string[]> = {
  'tres-en-raya': ['clásico', 'equis', 'círculo', 'línea', 'tablero'],
  'cuatro-en-linea': ['conecta 4', 'fichas', 'gravedad', 'columnas'],
  memoria: ['parejas', 'cartas', 'animales', 'concentración'],
  'piedra-papel-tijera': ['rps', 'clásico', 'manos', 'suerte'],
  'trivia-familiar': ['preguntas', 'quiz', 'cultura', 'conocimiento'],
  'dibuja-y-adivina': ['dibujo', 'pintar', 'pictionary', 'creatividad'],
  'adivina-quien': ['deducción', 'personajes', 'preguntas', 'misterio'],
  damas: ['tablero', 'reina', 'fichas', 'capturas'],
  palabras: ['letras', 'vocabulario', 'cadena', 'ingenio'],
  'quien-soy': ['personaje', 'deducción', 'preguntas', 'misterio'],
  charadas: ['mímica', 'actuar', 'adivinar', 'fiesta'],
  'telefono-descompuesto': ['frases', 'dibujo', 'cadena', 'risas'],
  ahorcado: ['letras', 'palabras', 'colgado', 'vocabulario'],
  'bingo-familiar': ['cartón', 'números', 'bingo', 'familia'],
  ajedrez: ['tablero', 'rey', 'mate', 'estrategia'],
  buscaminas: ['minas', 'campo', 'lógica', 'deducción'],
};

const KEYBOARD_ROOM_GAMES = new Set([
  'tres-en-raya',
  'cuatro-en-linea',
  'memoria',
  'piedra-papel-tijera',
  'trivia-familiar',
  'adivina-quien',
  'damas',
  'palabras',
  'quien-soy',
  'ahorcado',
  'bingo-familiar',
  'ajedrez',
  'buscaminas',
]);

const GAME_MODULES: Record<string, GameModuleMetadata> = {
  'carrera-nube': {
    engine: 'phaser',
    dimension: '2D',
    controls: ['touch', 'keyboard'],
    badge: 'Arcade 2D',
    tags: ['arcade', 'carreras', 'obstáculos', 'saltos', 'plataformas', 'solo', 'estrellas', 'nubes'],
    instructions: [
      'Corres automáticamente por la pista de nubes.',
      'Salta con Espacio, ↑ o el botón Saltar. En el aire puedes hacer un segundo salto.',
      'Mantén Planear (↓, Shift o el botón Planear) mientras caes para descender más despacio.',
      'Esquiva los cristales y recoge estrellas doradas: cada una suma 25 puntos. La velocidad sube poco a poco.',
    ],
  },
  'circuito-neon': {
    engine: 'three',
    dimension: '3D',
    controls: ['touch', 'keyboard'],
    tags: ['3d', 'three', 'rapier', 'carrera', 'neón', 'neon', 'arcade', 'orbes', 'esquivar', 'solo', 'autopista'],
    instructions: [
      'Tu esfera avanza sola por una autopista de neón con tres carriles.',
      'Muévete entre carriles con A/D, ←/→ o los botones Izquierda/Derecha.',
      'Salta con Espacio, ↑ o el botón Saltar para superar los muros bajos; los muros altos se esquivan cambiando de carril.',
      'Recoge orbes dorados: cada uno suma 50 puntos. Un choque termina la carrera y la velocidad aumenta con la distancia.',
    ],
  },
  'veintiuno-familiar': {
    engine: 'react',
    dimension: 'cartas',
    controls: ['touch', 'mouse'],
    badge: 'Cartas',
    tags: ['cartas', 'naipes', 'veintiuno', '21', 'blackjack', 'banca', 'casino', 'familiar', 'solo', 'suerte'],
    instructions: [
      'Empiezas con 100 fichas y una apuesta fija de 10 por mano contra la banca.',
      'Pide carta para acercarte a 21 sin pasarte; plántate para que la banca juegue (se planta en 17).',
      'Si ganas la mano sumas 20 fichas; si logras blackjack con las dos primeras cartas, 30. Si pierdes, restas 10; el empate devuelve tu apuesta.',
      'Juega todas las manos que quieras y pulsa «Cobrar y terminar» para guardar tu resultado. Sin apuestas reales: es solo diversión.',
    ],
  },
  'memoria-galactica': {
    engine: 'phaser',
    dimension: '2D',
    controls: ['touch', 'mouse'],
    badge: 'Memoria 2D',
    tags: ['memoria', 'parejas', 'espacio', 'galaxia', 'puzzle', 'cartas', 'concentración', 'solo', 'phaser'],
    instructions: [
      'Tienes 60 segundos para descubrir las 8 parejas espaciales ocultas en un tablero de 4×4 cartas.',
      'Toca una carta para girarla y luego otra: si coinciden se quedan descubiertas; si no, vuelven a ocultarse.',
      'Cada pareja suma 100 puntos y cada fallo resta 20. Al completar el tablero, el tiempo restante añade 10 puntos por segundo.',
      'No hay prisa por tocar rápido: recuerda la posición de cada símbolo y evita fallos.',
    ],
  },
  'diana-cosmica': {
    engine: 'three',
    dimension: '3D',
    controls: ['touch', 'mouse', 'keyboard'],
    tags: ['3d', 'three', 'rapier', 'diana', 'tiro', 'puntería', 'punteria', 'espacio', 'lanzar', 'esferas', 'blancos', 'solo'],
    instructions: [
      'Tienes 45 segundos para derribar todas las dianas espaciales que puedas.',
      'Apunta moviendo el ratón o deslizando el dedo; también puedes afinar con las flechas o WASD.',
      'Lanza esferas de luz con el botón Lanzar, con Espacio, haciendo clic en el escenario o tocando una diana.',
      'Cada diana suma 100 puntos y los aciertos consecutivos añaden +20 de racha (hasta +100). Un fallo reinicia la racha.',
    ],
  },
  'saltarin-estelar': {
    engine: 'phaser',
    dimension: '2D',
    controls: ['touch', 'keyboard'],
    badge: 'Plataformas 2D',
    tags: ['plataformas', 'plataforma', 'saltos', 'saltar', 'arcade', 'estrellas', 'altura', 'subir', 'escalar', 'trepar', 'solo', 'phaser'],
    instructions: [
      'Tienes 60 segundos para subir por plataformas flotantes lo más alto posible.',
      'Muévete con A/D, ←/→ o los botones Izquierda/Derecha, y salta con Espacio, ↑ o el botón Saltar.',
      'Mantén pulsado el salto para subir más alto; si lo sueltas pronto harás un salto más corto. Las plataformas se atraviesan desde abajo.',
      'Cada estrella suma 100 puntos y cada metro de altura 3 puntos. Si caes, vuelve a subir: el tiempo sigue corriendo.',
    ],
  },
};

const POPULAR_SLUGS = ['memoria-galactica', 'bingo-familiar', 'circuito-neon', 'veintiuno-familiar', 'ajedrez'];
const RECOMMENDED_SLUGS = ['memoria-galactica', 'saltarin-estelar', 'diana-cosmica', 'circuito-neon', 'carrera-nube', 'veintiuno-familiar', 'trivia-familiar'];
const INSTANT_SLUGS = new Set(['carrera-nube', 'circuito-neon', 'veintiuno-familiar', 'memoria-galactica', 'diana-cosmica', 'saltarin-estelar']);

export const INSTANT_PLAY_MODE: GamePlayMode = 'instant';

export function isInstantGame(game: Pick<Game, 'slug' | 'play_mode'>): boolean {
  return game.play_mode === 'instant' || INSTANT_SLUGS.has(game.slug);
}

export function isRoomGame(game: Pick<Game, 'slug' | 'play_mode'>): boolean {
  return !isInstantGame(game);
}

export function getGameModule(game: Pick<Game, 'slug' | 'play_mode'>): GameModuleMetadata {
  const known = GAME_MODULES[game.slug];
  if (known) return known;
  const controls: GameControl[] = ['touch', 'mouse'];
  if (KEYBOARD_ROOM_GAMES.has(game.slug)) controls.push('keyboard');
  return {
    engine: 'react',
    dimension: 'tablero',
    controls,
    tags: ROOM_TAGS[game.slug] ?? [],
  };
}

export function engineLabel(meta: GameModuleMetadata): string {
  if (meta.badge) return meta.badge;
  if (meta.engine === 'phaser') return 'Phaser 2D';
  if (meta.engine === 'three') return 'Three.js 3D';
  if (meta.dimension === 'cartas') return 'Cartas';
  return meta.dimension === 'fiesta' ? 'Fiesta' : 'Sala';
}

export function gameCompatibility(game: Game): string[] {
  const meta = getGameModule(game);
  const badges: string[] = [];
  if (meta.engine !== 'react') badges.push(engineLabel(meta));
  if (game.max_players === 1) badges.push('Solo');
  else if (game.min_players === 1) badges.push('Solo o multijugador');
  else badges.push('Multijugador');
  if (game.supports_bot) badges.push('Con IA');
  if (meta.controls.includes('touch')) badges.push('Táctil');
  if (meta.controls.includes('keyboard')) badges.push('Teclado');
  return badges;
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

export function searchableGameText(game: Game): string {
  const meta = getGameModule(game);
  return normalizeSearchText(
    [
      game.name,
      game.description,
      game.category,
      engineLabel(meta),
      meta.engine,
      meta.dimension,
      ...meta.tags,
    ].join(' '),
  );
}

export function searchGames(games: Game[], query: string): Game[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return games;
  const terms = normalized.split(/\s+/).filter(Boolean);
  return games.filter((game) => {
    const haystack = searchableGameText(game);
    return terms.every((term) => haystack.includes(term));
  });
}

export function getPopularGames(games: Game[], limit = 5): Game[] {
  const available = games.filter((game) => game.status === 'available');
  const bySlug = new Map(available.map((game) => [game.slug, game]));
  const picked: Game[] = [];
  for (const slug of POPULAR_SLUGS) {
    const game = bySlug.get(slug);
    if (game) picked.push(game);
  }
  for (const game of available) {
    if (picked.length >= limit) break;
    if (!picked.includes(game)) picked.push(game);
  }
  return picked.slice(0, limit);
}

/**
 * Recomendaciones explicables: primero juegos de las categorías que la persona
 * usa en este dispositivo (sin repetir los recientes), luego la selección
 * editorial. No se inventan estadísticas globales.
 */
export function getRecommendedGames(games: Game[], recentSlugs: string[], limit = 4): Game[] {
  const available = games.filter((game) => game.status === 'available');
  const bySlug = new Map(available.map((game) => [game.slug, game]));
  const recentSet = new Set(recentSlugs);
  const recentCategories = new Set(
    recentSlugs
      .map((slug) => bySlug.get(slug)?.category)
      .filter((category): category is string => Boolean(category)),
  );
  const picked: Game[] = [];
  const add = (game: Game | undefined) => {
    if (game && picked.length < limit && !picked.includes(game)) picked.push(game);
  };

  if (recentCategories.size > 0) {
    for (const game of available) {
      if (picked.length >= 3) break;
      if (!recentSet.has(game.slug) && recentCategories.has(game.category)) add(game);
    }
  }
  for (const slug of RECOMMENDED_SLUGS) {
    if (picked.length >= limit) break;
    const game = bySlug.get(slug);
    if (game && (recentCategories.size === 0 || !recentSet.has(game.slug))) add(game);
  }
  for (const game of getPopularGames(available, available.length)) {
    if (picked.length >= limit) break;
    add(game);
  }
  return picked;
}
