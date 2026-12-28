export type BingoModalityId =
  | 'linea'
  | 'x'
  | 'l'
  | 't'
  | 'esquinas'
  | 'carton_lleno';

const LEGACY_LINE_IDS = ['linea_horizontal', 'linea_vertical', 'diagonal'] as const;

export interface BingoModalityInfo {
  id: BingoModalityId;
  label: string;
  short: string;
  description: string;
}

export const BINGO_MODALITIES: BingoModalityInfo[] = [
  {
    id: 'linea',
    label: 'Cualquier línea',
    short: 'Línea',
    description: 'Completa una fila, una columna o cualquiera de las dos diagonales.',
  },
  {
    id: 'x',
    label: 'X',
    short: 'X',
    description: 'Completa las dos diagonales: 9 casillas contando el centro libre.',
  },
  {
    id: 'l',
    label: 'L',
    short: 'L',
    description: 'Completa dos brazos de 5 casillas que se juntan en una esquina.',
  },
  {
    id: 't',
    label: 'T',
    short: 'T',
    description: 'Completa una línea de 5 y otra perpendicular que nace en su centro.',
  },
  {
    id: 'esquinas',
    label: 'Cuatro esquinas (4)',
    short: 'Esquinas',
    description: 'Las cuatro esquinas forman un BINGO propio; no es X ni cartón lleno.',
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

export const DEFAULT_BINGO_MODALITIES: BingoModalityId[] = ['linea'];

export function isBingoModality(value: unknown): value is BingoModalityId {
  return typeof value === 'string' && BINGO_MODALITIES.some((item) => item.id === value);
}

export function normalizeBingoModalities(value: unknown): BingoModalityId[] {
  if (!Array.isArray(value)) return [...DEFAULT_BINGO_MODALITIES];
  const picked = new Set<BingoModalityId>();
  for (const id of value as unknown[]) {
    if (isBingoModality(id)) picked.add(id);
    else if (typeof id === 'string' && LEGACY_LINE_IDS.includes(id as (typeof LEGACY_LINE_IDS)[number])) picked.add('linea');
  }
  const ordered = BINGO_MODALITIES.map((item) => item.id).filter((id) => picked.has(id));
  return ordered.length > 0 ? ordered : [...DEFAULT_BINGO_MODALITIES];
}

export function bingoModalityLabel(value: string | null | undefined): string {
  const canonical = value && LEGACY_LINE_IDS.includes(value as (typeof LEGACY_LINE_IDS)[number]) ? 'linea' : value;
  return BINGO_MODALITIES.find((item) => item.id === canonical)?.label ?? 'Bingo';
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
