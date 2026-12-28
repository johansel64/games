import type { AvatarKey } from '../types';
import type { LocalProfile } from './profile';

export interface InstantScoreEntry {
  nickname: string;
  avatar: AvatarKey;
  score: number;
  playedAt: string;
  details?: Record<string, number | string>;
}

export interface InstantScoreRecord {
  entries: InstantScoreEntry[];
  best: number;
  isNewBest: boolean;
  rank: number | null;
}

const MAX_SCORES = 8;
const storageKey = (slug: string) => `gamehub.instant.scores.${slug}`;

function validEntry(value: unknown): value is InstantScoreEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<InstantScoreEntry>;
  return (
    typeof entry.nickname === 'string' &&
    typeof entry.avatar === 'string' &&
    typeof entry.score === 'number' &&
    Number.isFinite(entry.score) &&
    entry.score >= 0 &&
    typeof entry.playedAt === 'string'
  );
}

export function loadInstantScores(slug: string): InstantScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(validEntry)
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  } catch {
    return [];
  }
}

export function bestInstantScore(slug: string): number {
  return loadInstantScores(slug)[0]?.score ?? 0;
}

export function recordInstantScore(
  slug: string,
  profile: LocalProfile,
  score: number,
  details?: Record<string, number | string>,
): InstantScoreRecord {
  const previous = loadInstantScores(slug);
  const previousBest = previous[0]?.score ?? 0;
  const cleanScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const nickname = profile.nickname.trim() || 'Invitado';
  const entry: InstantScoreEntry = {
    nickname,
    avatar: profile.avatar,
    score: cleanScore,
    playedAt: new Date().toISOString(),
    ...(details ? { details } : {}),
  };
  const entries = [...previous, entry].sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
  const index = entries.indexOf(entry);
  const rank = index >= 0 ? index + 1 : null;
  try {
    window.localStorage.setItem(storageKey(slug), JSON.stringify(entries));
  } catch {
    // La partida sigue funcionando aunque el navegador bloquee el almacenamiento.
  }
  return {
    entries,
    best: entries[0]?.score ?? cleanScore,
    isNewBest: cleanScore > previousBest,
    rank,
  };
}
