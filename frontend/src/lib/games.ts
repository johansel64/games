import {
  Brain,
  CircleDot,
  Columns3,
  Drama,
  Gamepad2,
  Grid3x3,
  Hand,
  LayoutGrid,
  Pencil,
  Phone,
  Puzzle,
  Search,
  SpellCheck,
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
    soft: 'bg-[#FFE9E3]',
    gradient: 'from-[#FFE9E3] via-[#FFF4EC] to-[#FFD7CD]',
    blob: 'bg-[#FFC7B9]',
    chip: 'bg-white/85 text-[#B7352D]',
    text: 'text-[#D94A3D]',
    button: 'bg-coral text-white shadow-[0_4px_0_0_var(--color-coral-dark)]',
    artBadge: 'bg-white/90 text-[#B7352D]',
    leaderRow: 'border-[#FFC5BA] bg-[#FFF1ED]',
  },
  sun: {
    soft: 'bg-[#FFF2C8]',
    gradient: 'from-[#FFF2C8] via-[#FFF9E8] to-[#FFE28F]',
    blob: 'bg-[#FFD766]',
    chip: 'bg-white/85 text-[#966700]',
    text: 'text-[#B47B00]',
    button: 'bg-sun text-ink shadow-[0_4px_0_0_var(--color-sun-dark)]',
    artBadge: 'bg-white/90 text-[#966700]',
    leaderRow: 'border-[#FFE08A] bg-[#FFF9E7]',
  },
  mint: {
    soft: 'bg-[#D9F7F0]',
    gradient: 'from-[#D9F7F0] via-[#F0FCF8] to-[#B8EFE2]',
    blob: 'bg-[#8FE3D0]',
    chip: 'bg-white/85 text-[#0E7C69]',
    text: 'text-[#12846F]',
    button: 'bg-mint text-white shadow-[0_4px_0_0_var(--color-mint-dark)]',
    artBadge: 'bg-white/90 text-[#0E7C69]',
    leaderRow: 'border-[#A9EADB] bg-[#EFFBF8]',
  },
  sky: {
    soft: 'bg-[#DDF5FD]',
    gradient: 'from-[#DDF5FD] via-[#F1FBFE] to-[#BDE9F8]',
    blob: 'bg-[#8EDBF3]',
    chip: 'bg-white/85 text-[#0F7A9D]',
    text: 'text-[#147FA3]',
    button: 'bg-sky text-ink shadow-[0_4px_0_0_var(--color-sky-dark)]',
    artBadge: 'bg-white/90 text-[#0F7A9D]',
    leaderRow: 'border-[#A7E3F5] bg-[#EFFAFD]',
  },
  grape: {
    soft: 'bg-[#EEE5FF]',
    gradient: 'from-[#EEE5FF] via-[#F8F4FF] to-[#DAC8FF]',
    blob: 'bg-[#C6ABFA]',
    chip: 'bg-white/85 text-[#5B32BF]',
    text: 'text-[#6A3FD1]',
    button: 'bg-grape text-white shadow-[0_4px_0_0_var(--color-grape-dark)]',
    artBadge: 'bg-white/90 text-[#5B32BF]',
    leaderRow: 'border-[#D4C0FF] bg-[#F6F1FF]',
  },
  rose: {
    soft: 'bg-[#FFE4F2]',
    gradient: 'from-[#FFE4F2] via-[#FFF3F9] to-[#FFC9E3]',
    blob: 'bg-[#F9A9D0]',
    chip: 'bg-white/85 text-[#A83673]',
    text: 'text-[#B33F7D]',
    button: 'bg-rose text-white shadow-[0_4px_0_0_var(--color-rose-dark)]',
    artBadge: 'bg-white/90 text-[#A83673]',
    leaderRow: 'border-[#FFC5E0] bg-[#FFF1F8]',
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
  'spell-check': SpellCheck,
  'user-round': UserRound,
  drama: Drama,
  phone: Phone,
  puzzle: Puzzle,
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
    default:
      return null;
  }
}

