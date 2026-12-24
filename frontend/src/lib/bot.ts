import type { BotDifficulty } from '../types';

export const BOT_DIFFICULTIES: Array<{ id: BotDifficulty; label: string; hint: string }> = [
  { id: 'easy', label: 'Fácil', hint: 'Para empezar' },
  { id: 'normal', label: 'Normal', hint: 'Equilibrada' },
  { id: 'hard', label: 'Difícil', hint: 'Todo un reto' },
];

export function botDifficultyLabel(value: BotDifficulty | null | undefined): string {
  return BOT_DIFFICULTIES.find((item) => item.id === value)?.label ?? 'Normal';
}
