import type {
  BingoTvSnapshot,
  BotDifficulty,
  ChallengeEntryResponse,
  ChallengeScoreResponse,
  ChallengeSnapshot,
  Game,
  ReactionResponse,
  RoomEntryResponse,
  RoomPreview,
  Snapshot,
} from '../types';
import type { MinesweeperDifficulty } from './minesweeper';

const TOKEN_KEY = 'gamehub.guest_token';

export class ApiError extends Error {
  status: number;
  code: string;
  extra: Record<string, unknown>;

  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function getGuestToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setGuestToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Si el navegador bloquea localStorage, la sesión durará lo que dure la pestaña.
  }
}

interface RequestOptions {
  body?: unknown;
  method?: 'GET' | 'POST' | 'DELETE';
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getGuestToken();
  if (token) headers['X-Guest-Token'] = token;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'No pudimos conectar. Revisa tu conexión e inténtalo otra vez.');
  }

  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(
      response.status || 500,
      'BAD_RESPONSE',
      'El servidor respondió de una forma inesperada. Inténtalo de nuevo.',
    );
  }

  if (!response.ok || !payload || payload.ok !== true) {
    const error = payload?.error ?? {};
    const { code, message, ...extra } = error;
    throw new ApiError(
      response.status || 500,
      typeof code === 'string' ? code : 'UNKNOWN_ERROR',
      typeof message === 'string' ? message : 'Ocurrió un error inesperado.',
      extra as Record<string, unknown>,
    );
  }

  return payload.data as T;
}

function saveReturnedToken(data: { token?: string | null }): void {
  if (data.token) setGuestToken(data.token);
}

export const api = {
  async getGames(): Promise<Game[]> {
    const data = await request<{ games: Game[] }>('/games');
    return data.games;
  },

  previewRoom(code: string): Promise<RoomPreview> {
    return request<RoomPreview>(`/rooms/${encodeURIComponent(code)}/preview`);
  },

  getBingoTvState(code: string): Promise<BingoTvSnapshot> {
    return request<BingoTvSnapshot>(`/rooms/${encodeURIComponent(code)}/tv`);
  },

  async createRoom(payload: {
    game_slug: string;
    nickname: string;
    avatar: string;
    bot?: boolean;
    bot_difficulty?: BotDifficulty;
  }): Promise<RoomEntryResponse> {
    const data = await request<RoomEntryResponse>('/rooms', { method: 'POST', body: payload });
    saveReturnedToken(data);
    return data;
  },

  async joinRoom(code: string, payload: { nickname: string; avatar: string }): Promise<RoomEntryResponse> {
    const data = await request<RoomEntryResponse>(`/rooms/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: payload,
    });
    saveReturnedToken(data);
    return data;
  },

  getRoomState(code: string, afterReactionId: number | null): Promise<Snapshot> {
    const query = afterReactionId === null ? '' : `?after_reaction_id=${afterReactionId}`;
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/state${query}`);
  },

  kickPlayer(code: string, playerId: number): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/kick`, {
      method: 'POST',
      body: { player_id: playerId },
    });
  },

  startGame(code: string): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/start`, { method: 'POST' });
  },

  rematch(code: string): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/rematch`, { method: 'POST' });
  },

  restartGame(code: string): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/restart`, { method: 'POST' });
  },

  setMode(code: string, payload: { mode: string; playlist?: string[] }): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/mode`, {
      method: 'POST',
      body: payload,
    });
  },

  setTeam(code: string, payload: { player_id: number; team: number }): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/team`, {
      method: 'POST',
      body: payload,
    });
  },

  updateSettings(
    code: string,
    payload: {
      category?: string;
      bingo_modalities?: string[];
      bingo_highlight_called?: boolean;
      minesweeper_difficulty?: MinesweeperDifficulty;
    },
  ): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/settings`, {
      method: 'POST',
      body: payload,
    });
  },

  leagueNext(code: string): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/league/next`, { method: 'POST' });
  },

  setBot(code: string, payload: { enabled: boolean; difficulty?: BotDifficulty }): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/bot`, {
      method: 'POST',
      body: payload,
    });
  },

  changeGame(code: string, payload: { game_slug: string }): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/game`, {
      method: 'POST',
      body: payload,
    });
  },

  backToLobby(code: string): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/lobby`, { method: 'POST' });
  },

  async closeRoom(code: string): Promise<void> {
    await request<{ closed: boolean }>(`/rooms/${encodeURIComponent(code)}/close`, { method: 'POST' });
  },

  leaveRoom(code: string): Promise<{ left: boolean; closed: boolean }> {
    return request<{ left: boolean; closed: boolean }>(`/rooms/${encodeURIComponent(code)}/leave`, {
      method: 'POST',
    });
  },

  addQuestion(
    code: string,
    payload: { prompt: string; options: string[]; correct_index: number },
  ): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/questions`, {
      method: 'POST',
      body: payload,
    });
  },

  deleteQuestion(code: string, questionId: number): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/questions/${questionId}`, {
      method: 'DELETE',
    });
  },

  sendReaction(code: string, kind: 'emoji' | 'quick', content: string): Promise<ReactionResponse> {
    return request<ReactionResponse>(`/rooms/${encodeURIComponent(code)}/reactions`, {
      method: 'POST',
      body: { kind, content },
    });
  },

  gameAction(
    code: string,
    payload: { client_move_id: string; type: string; payload: Record<string, unknown> },
  ): Promise<Snapshot> {
    return request<Snapshot>(`/rooms/${encodeURIComponent(code)}/game/action`, {
      method: 'POST',
      body: payload,
    });
  },

  getChallenge(code: string): Promise<ChallengeSnapshot> {
    return request<ChallengeSnapshot>(`/challenges/${encodeURIComponent(code)}`);
  },

  async createChallenge(payload: { game_slug: string; nickname: string; avatar: string }): Promise<ChallengeEntryResponse> {
    const data = await request<ChallengeEntryResponse>('/challenges', { method: 'POST', body: payload });
    saveReturnedToken(data);
    return data;
  },

  async joinChallenge(
    code: string,
    payload: { nickname: string; avatar: string },
  ): Promise<ChallengeEntryResponse> {
    const data = await request<ChallengeEntryResponse>(`/challenges/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: payload,
    });
    saveReturnedToken(data);
    return data;
  },

  submitChallengeScore(
    code: string,
    payload: { score: number; details?: Record<string, string | number | boolean> },
  ): Promise<ChallengeScoreResponse> {
    return request<ChallengeScoreResponse>(`/challenges/${encodeURIComponent(code)}/scores`, {
      method: 'POST',
      body: payload,
    });
  },

  closeChallenge(code: string): Promise<{ closed: boolean }> {
    return request<{ closed: boolean }>(`/challenges/${encodeURIComponent(code)}/close`, { method: 'POST' });
  },
};

export function isTerminalRoomError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403 || error.status === 404 || error.status === 410)
  );
}

export function friendlyRoomError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.';
}
