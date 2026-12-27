import type { Player, Snapshot } from '../types';

export interface GameComponentProps {
  snapshot: Snapshot;
  clockOffset: number;
  /** Devuelve el snapshot actualizado si la acción se aceptó, o null si falló. */
  onAction: (type: string, payload: Record<string, unknown>) => Promise<Snapshot | null>;
  /** Solo Bingo: el anfitrión activa o desactiva la ayuda que resalta los números cantados. */
  onUpdateBingoHelp?: (enabled: boolean) => Promise<boolean>;
}

const FALLBACK_PLAYER: Player = {
  id: 0,
  nickname: 'Jugador',
  avatar: 'zorro',
  role: 'player',
  team: null,
  is_bot: false,
  is_host: false,
  is_you: false,
  online: false,
  joined_at: null,
};

export function findPlayer(snapshot: Snapshot, playerId: number | null | undefined): Player | undefined {
  if (playerId === null || playerId === undefined) return undefined;
  return snapshot.players.find((player) => player.id === playerId);
}

export function displayPlayer(snapshot: Snapshot, playerId: number | null | undefined): Player {
  return findPlayer(snapshot, playerId) ?? { ...FALLBACK_PLAYER, id: playerId ?? 0 };
}

export function num(map: Record<string, number> | undefined | null, playerId: number): number {
  if (!map) return 0;
  const value = map[String(playerId)];
  return typeof value === 'number' ? value : Number(value ?? 0);
}

export function strMap<T>(map: Record<string, T> | undefined | null, playerId: number): T | undefined {
  if (!map) return undefined;
  return map[String(playerId)];
}
