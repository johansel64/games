export type BingoModalityId =
  | 'linea_horizontal'
  | 'linea_vertical'
  | 'diagonal'
  | 'esquinas'
  | 'carton_lleno';

export interface BingoModalityInfo {
  id: BingoModalityId;
  label: string;
  short: string;
  description: string;
}

export const BINGO_MODALITIES: BingoModalityInfo[] = [
  {
    id: 'linea_horizontal',
    label: 'Línea horizontal',
    short: 'Horizontal',
    description: 'Completa una fila de 5 casillas.',
  },
  {
    id: 'linea_vertical',
    label: 'Línea vertical',
    short: 'Vertical',
    description: 'Completa una columna de 5 casillas.',
  },
  {
    id: 'diagonal',
    label: 'Línea diagonal',
    short: 'Diagonal',
    description: 'Completa una diagonal de 5 casillas.',
  },
  {
    id: 'esquinas',
    label: 'Cuatro esquinas',
    short: 'Esquinas',
    description: 'Marca las cuatro esquinas del cartón.',
  },
  {
    id: 'carton_lleno',
    label: 'Cartón lleno',
    short: 'Cartón lleno',
    description: 'Marca todas las casillas del cartón.',
  },
];

export const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
export type BingoLetter = (typeof BINGO_LETTERS)[number];

export const DEFAULT_BINGO_MODALITIES: BingoModalityId[] = ['linea_horizontal'];

export function isBingoModality(value: unknown): value is BingoModalityId {
  return typeof value === 'string' && BINGO_MODALITIES.some((item) => item.id === value);
}

export function normalizeBingoModalities(value: unknown): BingoModalityId[] {
  if (!Array.isArray(value)) return [...DEFAULT_BINGO_MODALITIES];
  const picked = new Set(value.filter(isBingoModality));
  const ordered = BINGO_MODALITIES.map((item) => item.id).filter((id) => picked.has(id));
  return ordered.length > 0 ? ordered : [...DEFAULT_BINGO_MODALITIES];
}

export function bingoModalityLabel(value: string | null | undefined): string {
  return BINGO_MODALITIES.find((item) => item.id === value)?.label ?? 'Bingo';
}

export function bingoLetterForNumber(number: number): BingoLetter {
  const index = Math.max(0, Math.min(BINGO_LETTERS.length - 1, Math.floor((number - 1) / 15)));
  return BINGO_LETTERS[index];
}

export function bingoColumnRange(letter: BingoLetter): [number, number] {
  const index = BINGO_LETTERS.indexOf(letter);
  const min = index * 15 + 1;
  return [min, min + 14];
}
