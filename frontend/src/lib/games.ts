import {
  Brain,
  Bomb,
  CircleDot,
  Columns3,
  Crown,
  Drama,
  Gamepad2,
  Grid3x3,
  Hand,
  LayoutGrid,
  Orbit,
  Pencil,
  Phone,
  Puzzle,
  Rocket,
  Search,
  Spade,
  SpellCheck,
  Star,
  Target,
  Ticket,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

export interface GameTheme {
  soft: string;
  gradient: string;
  blob: string;
  chip: string;
  text: string;
  button: string;
  artBadge: string;
  leaderRow: string;
}

const THEMES: Record<string, GameTheme> = {
  coral: {
    soft: 'bg-[#331C2B]',
    gradient: 'from-[#FFE9E3] via-[#FFF4EC] to-[#FFD7CD]',
    blob: 'bg-[#FFC7B9]',
    chip: 'bg-white/85 text-[#B7352D]',
    text: 'text-[#fda4af]',
    button: 'bg-[#fb7185] text-[#2b0a14] shadow-[0_4px_0_0_#9f1239]',
    artBadge: 'bg-white/90 text-[#B7352D]',
    leaderRow: 'border-[#7f2f3f] bg-[#2d1a26]',
  },
  sun: {
    soft: 'bg-[#2E2415]',
    gradient: 'from-[#FFF2C8] via-[#FFF9E8] to-[#FFE28F]',
    blob: 'bg-[#FFD766]',
    chip: 'bg-white/85 text-[#966700]',
    text: 'text-[#fbbf24]',
    button: 'bg-[#f59e0b] text-[#241604] shadow-[0_4px_0_0_#92400e]',
    artBadge: 'bg-white/90 text-[#966700]',
    leaderRow: 'border-[#8a5a14] bg-[#2a2113]',
  },
  mint: {
    soft: 'bg-[#102d29]',
    gradient: 'from-[#D9F7F0] via-[#F0FCF8] to-[#B8EFE2]',
    blob: 'bg-[#8FE3D0]',
    chip: 'bg-white/85 text-[#0E7C69]',
    text: 'text-[#6ee7b7]',
    button: 'bg-[#34d399] text-[#04231b] shadow-[0_4px_0_0_#047857]',
    artBadge: 'bg-white/90 text-[#0E7C69]',
    leaderRow: 'border-[#1f6f5f] bg-[#112925]',
  },
  sky: {
    soft: 'bg-[#102b38]',
    gradient: 'from-[#DDF5FD] via-[#F1FBFE] to-[#BDE9F8]',
    blob: 'bg-[#8EDBF3]',
    chip: 'bg-white/85 text-[#0F7A9D]',
    text: 'text-[#67e8f9]',
    button: 'bg-[#22d3ee] text-[#06222a] shadow-[0_4px_0_0_#0e7490]',
    artBadge: 'bg-white/90 text-[#0F7A9D]',
    leaderRow: 'border-[#1b6478] bg-[#102631]',
  },
  grape: {
    soft: 'bg-[#241d45]',
    gradient: 'from-[#EEE5FF] via-[#F8F4FF] to-[#DAC8FF]',
    blob: 'bg-[#C6ABFA]',
    chip: 'bg-white/85 text-[#5B32BF]',
    text: 'text-[#c4b5fd]',
    button: 'bg-grape text-white shadow-[0_4px_0_0_#4c1d95]',
    artBadge: 'bg-white/90 text-[#5B32BF]',
    leaderRow: 'border-[#4c3b8a] bg-[#211b3a]',
  },
  rose: {
    soft: 'bg-[#32192d]',
    gradient: 'from-[#FFE4F2] via-[#FFF3F9] to-[#FFC9E3]',
    blob: 'bg-[#F9A9D0]',
    chip: 'bg-white/85 text-[#A83673]',
    text: 'text-[#f9a8d4]',
    button: 'bg-[#f472b6] text-[#2b0b1c] shadow-[0_4px_0_0_#9d174d]',
    artBadge: 'bg-white/90 text-[#A83673]',
    leaderRow: 'border-[#753253] bg-[#2c1827]',
  },
};

export function getGameTheme(theme: string): GameTheme {
  return THEMES[theme] ?? THEMES.coral;
}

const GAME_ICONS: Record<string, LucideIcon> = {
  'grid-3x3': Grid3x3,
  'columns-3': Columns3,
  'layout-grid': LayoutGrid,
  hand: Hand,
  brain: Brain,
  pencil: Pencil,
  search: Search,
  'circle-dot': CircleDot,
  crown: Crown,
  bomb: Bomb,
  rocket: Rocket,
  orbit: Orbit,
  target: Target,
  star: Star,
  spade: Spade,
  'spell-check': SpellCheck,
  'user-round': UserRound,
  drama: Drama,
  phone: Phone,
  puzzle: Puzzle,
  ticket: Ticket,
};

export function getGameIcon(icon: string): LucideIcon {
  return GAME_ICONS[icon] ?? Gamepad2;
}

export function playersLabel(min: number, max: number): string {
  if (min === max) {
    return min === 2 ? '2 jugadores' : `${min} jugadores`;
  }
  return `${min} a ${max} jugadores`;
}

export function isAvailable(game: { status: string }): boolean {
  return game.status === 'available';
}

/** Texto de puntuación para resultados; null cuando el juego se define solo por ganar/empatar. */
export function scoreText(slug: string, score: number): string | null {
  switch (slug) {
    case 'trivia-familiar':
      return `${score} ${score === 1 ? 'punto' : 'puntos'}`;
    case 'memoria':
      return `${score} ${score === 1 ? 'pareja' : 'parejas'}`;
    case 'piedra-papel-tijera':
      return `${score} ${score === 1 ? 'punto' : 'puntos'}`;
    case 'dibuja-y-adivina':
      return `${score} ${score === 1 ? 'punto' : 'puntos'}`;
    case 'palabras':
    case 'ahorcado':
    case 'charadas':
    case 'quien-soy':
      return `${score} ${score === 1 ? 'punto' : 'puntos'}`;
    case 'bingo-familiar':
      return `${score} ${score === 1 ? 'bingo' : 'bingos'}`;
    default:
      return null;
  }
}

