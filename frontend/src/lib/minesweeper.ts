export type MinesweeperDifficulty = 'easy' | 'normal' | 'hard';

export const MINESWEEPER_DIFFICULTIES: Array<{
  id: MinesweeperDifficulty;
  label: string;
  board: string;
  mines: number;
  description: string;
}> = [
  { id: 'easy', label: 'Fácil', board: '9×9', mines: 10, description: '81 casillas · ideal para empezar' },
  { id: 'normal', label: 'Normal', board: '16×16', mines: 40, description: '256 casillas · reto clásico' },
  { id: 'hard', label: 'Difícil', board: '30×16', mines: 99, description: '480 casillas · para expertos' },
];
