import type { BotDifficulty } from '../types';

export const BOT_DIFFICULTIES: Array<{ id: BotDifficulty; label: string; hint: string }> = [
  { id: 'easy', label: 'Fácil', hint: 'Muy relajada, se equivoca a menudo' },
  { id: 'normal', label: 'Normal', hint: 'Intermedia, a veces se distrae' },
  { id: 'hard', label: 'Difícil', hint: 'Exigente, pero puede fallar' },
];

export function botDifficultyLabel(value: BotDifficulty | null | undefined): string {
  return BOT_DIFFICULTIES.find((item) => item.id === value)?.label ?? 'Normal';
}
