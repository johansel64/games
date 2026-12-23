export type AvatarKey =
  | 'zorro'
  | 'panda'
  | 'rana'
  | 'pulpo'
  | 'leon'
  | 'tigre'
  | 'koala'
  | 'pinguino'
  | 'unicornio'
  | 'mono'
  | 'perro'
  | 'gato';

export type GameStatus = 'available' | 'coming_soon';

export interface Game {
  id: number;
  slug: string;
  name: string;
  description: string;
  category: string;
  min_players: number;
  max_players: number;
  status: GameStatus;
  icon: string;
  theme: string;
  sort_order: number;
}

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface Player {
  id: number;
  nickname: string;
  avatar: string;
  role: 'host' | 'player';
  is_host: boolean;
  is_you: boolean;
  online: boolean;
  joined_at: string | null;
}

export interface GameSession {
  round_number: number;
  version: number;
  status: 'active' | 'finished';
  state: Record<string, any>;
  started_at: string | null;
  finished_at: string | null;
}

export type Outcome = 'win' | 'draw' | 'loss';

export interface GameResult {
  player_id: number;
  nickname: string;
  avatar: string;
  score: number;
  position: number;
  outcome: Outcome;
  is_you: boolean;
  details: Record<string, any>;
}

export interface Reaction {
  id: number;
  player_id: number;
  nickname: string;
  avatar: string;
  kind: 'emoji' | 'quick';
  content: string;
  created_at: string | null;
}

export interface CustomQuestion {
  id: number;
  prompt: string;
  options: string[];
  created_by_player_id: number;
  created_by_nickname: string;
  created_at: string | null;
  correct_index?: number;
}

export interface Snapshot {
  server_time: number;
  room: {
    code: string;
    status: RoomStatus;
    game: Game;
    host_player_id: number;
    created_at: string | null;
  };
  players: Player[];
  viewer: {
    player_id: number;
    is_host: boolean;
  };
  session: GameSession | null;
  results: GameResult[] | null;
  custom_questions: CustomQuestion[];
  last_reaction_id: number;
  reactions: Reaction[];
}

export interface RoomPreview {
  code: string;
  status: RoomStatus;
  game: Game;
  host: { nickname: string; avatar: string } | null;
  players_count: number;
  max_players: number;
}

export interface RoomEntryResponse {
  code: string;
  token: string | null;
  snapshot: Snapshot;
}

export interface ReactionResponse {
  reaction: Reaction;
  last_reaction_id: number;
}
