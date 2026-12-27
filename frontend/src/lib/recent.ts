const RECENT_KEY = 'gamehub.recent_games';
const MAX_RECENT = 6;

export function loadRecentGames(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function pushRecentGame(slug: string): string[] {
  const current = loadRecentGames();
  const next = [slug, ...current.filter((item) => item !== slug)].slice(0, MAX_RECENT);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Sin persistencia si el navegador la bloquea.
  }
  return next;
}
